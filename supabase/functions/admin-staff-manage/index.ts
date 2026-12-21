import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type StaffRole = "super_admin" | "health_staff";

interface CreateStaffBody {
  action: "create";
  full_name?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
}

interface SetActiveBody {
  action: "set_active";
  userId?: unknown;
  isActive?: unknown;
}

interface ResetPasswordBody {
  action: "reset_password";
  userId?: unknown;
  newPassword?: unknown;
}

type RequestBody = CreateStaffBody | SetActiveBody | ResetPasswordBody;

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidRole(role: unknown): role is StaffRole {
  return role === "super_admin" || role === "health_staff";
}

function isDuplicateEmailAuthError(error: {
  message?: string;
  code?: string;
  status?: number;
} | null): boolean {
  if (!error) return false;
  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "email_exists" ||
    code === "user_already_exists" ||
    msg.includes("already been registered") ||
    msg.includes("already registered") ||
    msg.includes("already exists") ||
    msg.includes("duplicate")
  );
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed. Use POST." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    console.error("[admin-staff-manage] Missing Supabase environment variables.");
    return jsonResponse(
      { error: "Server configuration error. Please contact an administrator." },
      500,
    );
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !/^Bearer\s+/i.test(authHeader)) {
    return jsonResponse(
      { error: "Missing or malformed Authorization header." },
      401,
    );
  }

  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return jsonResponse(
      { error: "Missing or malformed Authorization header." },
      401,
    );
  }

  // 1) Authenticate caller JWT explicitly using the extracted Bearer token
  const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: { Authorization: authHeader },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const {
    data: { user: callerUser },
    error: callerAuthError,
  } = await callerClient.auth.getUser(token);

  if (callerAuthError || !callerUser) {
    return jsonResponse({ error: "Invalid or expired session token." }, 401);
  }

  // 2) Verify caller is an ACTIVE super_admin using service_role client
  const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: callerProfile, error: callerProfileError } = await adminClient
    .from("bhw_users")
    .select("id, email, role, is_active")
    .eq("id", callerUser.id)
    .maybeSingle();

  if (
    callerProfileError ||
    !callerProfile ||
    callerProfile.role !== "super_admin" ||
    callerProfile.is_active !== true
  ) {
    if (callerProfileError) {
      console.error(
        "[admin-staff-manage] Caller role verification failed:",
        callerProfileError.message,
      );
    }
    return jsonResponse(
      { error: "Forbidden: Active Super Admin privileges are required." },
      403,
    );
  }

  // 3) Parse request payload
  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400);
  }

  if (!body || typeof body !== "object" || typeof body.action !== "string") {
    return jsonResponse({ error: "Missing required field: action." }, 400);
  }

  // ── ACTION: create ────────────────────────────────────────────────────────
  if (body.action === "create") {
    const fullName =
      typeof body.full_name === "string" ? body.full_name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role;

    if (!fullName) {
      return jsonResponse({ error: "Full name is required." }, 400);
    }
    if (!email || !isValidEmail(email)) {
      return jsonResponse({ error: "A valid email address is required." }, 400);
    }
    if (password.length < 8) {
      return jsonResponse(
        { error: "Temporary password must be at least 8 characters." },
        400,
      );
    }
    if (!isValidRole(role)) {
      return jsonResponse(
        { error: "Role must be 'health_staff' or 'super_admin'." },
        400,
      );
    }

    // Pre-check if email already exists in public.bhw_users
    const { data: existingEmailRow, error: existingEmailError } =
      await adminClient
        .from("bhw_users")
        .select("id")
        .eq("email", email)
        .limit(1)
        .maybeSingle();

    if (existingEmailError) {
      console.error(
        "[admin-staff-manage] Existing email pre-check failed:",
        existingEmailError.message,
      );
      return jsonResponse(
        { error: "Unable to verify email availability. Please try again." },
        500,
      );
    }

    if (existingEmailRow) {
      return jsonResponse(
        { error: "A staff account with this email address already exists." },
        409,
      );
    }

    const { data: createdAuth, error: createAuthError } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

    if (createAuthError || !createdAuth.user) {
      console.error(
        "[admin-staff-manage] Auth createUser failed:",
        createAuthError?.message ?? "No user returned",
      );
      if (isDuplicateEmailAuthError(createAuthError)) {
        return jsonResponse(
          { error: "An account with this email address is already registered." },
          409,
        );
      }
      if ((createAuthError?.message ?? "").toLowerCase().includes("password")) {
        return jsonResponse(
          {
            error:
              "Password does not meet security requirements. Use at least 8 characters.",
          },
          400,
        );
      }
      return jsonResponse(
        { error: "Unable to create staff account. Please try again." },
        400,
      );
    }

    const newUserId = createdAuth.user.id;

    const rollbackCreatedUser = async () => {
      const { error: deleteProfileErr } = await adminClient
        .from("bhw_users")
        .delete()
        .eq("id", newUserId);
      if (deleteProfileErr) {
        console.error(
          "[admin-staff-manage] Rollback profile delete failed:",
          deleteProfileErr.message,
        );
      }
      const { error: rollbackAuthErr } =
        await adminClient.auth.admin.deleteUser(newUserId);
      if (rollbackAuthErr) {
        console.error(
          "[admin-staff-manage] Rollback deleteUser failed:",
          rollbackAuthErr.message,
        );
      }
    };

    // Check whether an auth.users trigger already auto-inserted a bhw_users row.
    const { data: existingProfile, error: profileLookupError } =
      await adminClient
        .from("bhw_users")
        .select("id")
        .eq("id", newUserId)
        .maybeSingle();

    if (profileLookupError) {
      console.error(
        "[admin-staff-manage] Profile auto-trigger check failed:",
        profileLookupError.message,
      );
      await rollbackCreatedUser();
      return jsonResponse(
        {
          error:
            "Unable to finish setting up the staff profile. Please try again.",
        },
        500,
      );
    }

    // Use the CALLER's authenticated client so `trg_audit_bhw_users` attributes
    // the profile write to the acting Super Admin.
    // Note: when updating an auto-created row, omit `email` so we never trip
    // the `bhw_users.email` immutability guard in `prevent_privilege_escalation`.
    const profileQuery = existingProfile
      ? callerClient
          .from("bhw_users")
          .update({
            full_name: fullName,
            role,
            is_active: true,
          })
          .eq("id", newUserId)
          .select("id, full_name, email, role, is_active, updated_at")
          .single()
      : callerClient
          .from("bhw_users")
          .insert([
            {
              id: newUserId,
              full_name: fullName,
              email,
              role,
              is_active: true,
            },
          ])
          .select("id, full_name, email, role, is_active, updated_at")
          .single();

    const { data: savedStaff, error: saveProfileError } = await profileQuery;

    if (saveProfileError || !savedStaff) {
      console.error(
        "[admin-staff-manage] Profile write failed:",
        saveProfileError?.message ?? "No profile row returned",
      );
      await rollbackCreatedUser();
      return jsonResponse(
        {
          error:
            "Unable to finish setting up the staff profile. Please try again.",
        },
        400,
      );
    }

    return jsonResponse({ staff: savedStaff }, 201);
  }

  // ── ACTION: set_active ────────────────────────────────────────────────────
  if (body.action === "set_active") {
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    const isActive = body.isActive;

    if (!userId || typeof isActive !== "boolean") {
      return jsonResponse(
        {
          error:
            "Fields 'userId' (string) and 'isActive' (boolean) are required.",
        },
        400,
      );
    }

    if (userId === callerUser.id) {
      return jsonResponse(
        {
          error:
            "Super Admins cannot deactivate or modify their own active status.",
        },
        400,
      );
    }

    const { data: targetStaff, error: targetError } = await adminClient
      .from("bhw_users")
      .select("id, email, role, is_active")
      .eq("id", userId)
      .maybeSingle();

    if (targetError) {
      console.error(
        "[admin-staff-manage] Target lookup failed:",
        targetError.message,
      );
      return jsonResponse(
        { error: "Unable to verify target staff account. Please try again." },
        500,
      );
    }

    if (!targetStaff) {
      return jsonResponse({ error: "Target staff account not found." }, 404);
    }

    if (
      !isActive &&
      targetStaff.role === "super_admin" &&
      targetStaff.is_active === true
    ) {
      const { count, error: countError } = await adminClient
        .from("bhw_users")
        .select("id", { count: "exact", head: true })
        .eq("role", "super_admin")
        .eq("is_active", true)
        .neq("id", userId);

      if (countError) {
        console.error(
          "[admin-staff-manage] Active Super Admin count failed:",
          countError.message,
        );
        return jsonResponse(
          { error: "Unable to verify remaining Super Admin count." },
          500,
        );
      }
      if ((count ?? 0) === 0) {
        return jsonResponse(
          { error: "Cannot deactivate the last active Super Admin." },
          400,
        );
      }
    }

    // Update bhw_users.is_active using caller's authenticated client so
    // RLS + triggers + audit_logs attribute the change to the real Super Admin.
    const { data: updatedStaff, error: updateProfileError } = await callerClient
      .from("bhw_users")
      .update({ is_active: isActive })
      .eq("id", userId)
      .select("id, full_name, email, role, is_active, updated_at")
      .single();

    if (updateProfileError || !updatedStaff) {
      console.error(
        "[admin-staff-manage] Status update failed:",
        updateProfileError?.message ?? "No updated row returned",
      );
      return jsonResponse(
        {
          error: "Unable to update staff account status. Please try again.",
        },
        400,
      );
    }

    // Sync Auth-layer ban so deactivated users are blocked at GoTrue too.
    const { error: authBanError } = await adminClient.auth.admin.updateUserById(
      userId,
      { ban_duration: isActive ? "none" : "876000h" },
    );

    if (authBanError) {
      console.error(
        "[admin-staff-manage] Auth ban update failed:",
        authBanError.message,
      );
      // Revert bhw_users.is_active so DB and Auth do not drift apart.
      await callerClient
        .from("bhw_users")
        .update({ is_active: targetStaff.is_active })
        .eq("id", userId);
      return jsonResponse(
        {
          error:
            "Unable to synchronize sign-in status. Changes were rolled back.",
        },
        500,
      );
    }

    // Revoke existing active sessions when deactivating.
    let sessionsRevoked = 0;
    if (!isActive) {
      const { data: revokedCount, error: revokeError } = await adminClient.rpc(
        "revoke_staff_sessions",
        { target_user_id: userId },
      );
      if (revokeError) {
        console.warn(
          "[admin-staff-manage] revoke_staff_sessions RPC skipped/failed:",
          revokeError.message,
        );
      } else if (typeof revokedCount === "number") {
        sessionsRevoked = revokedCount;
      }
    }

    return jsonResponse({
      staff: updatedStaff,
      sessionsRevoked,
    });
  }

  // ── ACTION: reset_password ────────────────────────────────────────────────
  if (body.action === "reset_password") {
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    const newPassword =
      typeof body.newPassword === "string" ? body.newPassword : "";

    if (!userId) {
      return jsonResponse({ error: "Field 'userId' is required." }, 400);
    }
    if (newPassword.length < 8) {
      return jsonResponse(
        { error: "New password must be at least 8 characters." },
        400,
      );
    }

    const { data: targetStaff, error: targetError } = await adminClient
      .from("bhw_users")
      .select("id, email")
      .eq("id", userId)
      .maybeSingle();

    if (targetError) {
      console.error(
        "[admin-staff-manage] Target lookup for password reset failed:",
        targetError.message,
      );
      return jsonResponse(
        { error: "Unable to verify target staff account. Please try again." },
        500,
      );
    }

    if (!targetStaff) {
      return jsonResponse({ error: "Target staff account not found." }, 404);
    }

    const { error: pwError } = await adminClient.auth.admin.updateUserById(
      userId,
      { password: newPassword },
    );

    if (pwError) {
      console.error(
        "[admin-staff-manage] Password reset failed:",
        pwError.message,
      );
      if ((pwError.message ?? "").toLowerCase().includes("password")) {
        return jsonResponse(
          {
            error:
              "Password does not meet security requirements. Use at least 8 characters.",
          },
          400,
        );
      }
      return jsonResponse(
        { error: "Unable to update staff password. Please try again." },
        400,
      );
    }

    // Record an audit event for the password reset (non-fatal if audit_logs unavailable).
    const { error: auditErr } = await adminClient.from("audit_logs").insert([
      {
        actor_id: callerUser.id,
        actor_email: callerUser.email || callerProfile.email || "super_admin",
        actor_role: "super_admin",
        action: "UPDATE",
        target_table: "bhw_users",
        target_id: userId,
        summary: `Reset password for staff account ${targetStaff.email}`,
        metadata: { email: targetStaff.email, password_reset: true },
      },
    ]);
    if (auditErr) {
      console.warn(
        "[admin-staff-manage] Password reset audit insert warning:",
        auditErr.message,
      );
    }

    return jsonResponse({ ok: true, userId });
  }

  return jsonResponse(
    {
      error:
        "Unsupported action. Expected 'create', 'set_active', or 'reset_password'.",
    },
    400,
  );
});
