import { RouterProvider } from "react-router";
import { router } from "./routes";
import { AuthProvider } from "./context/AuthContext";
import { LanguageProvider } from "./context/LanguageContext";
import { OfflineBadge } from "./components/shared/OfflineBadge";
import { InstallPrompt } from "./components/shared/InstallPrompt";
import { SwUpdateToast } from "./components/shared/SwUpdateToast";
import { ErrorBoundary } from "./components/shared/ErrorBoundary";
import { Toaster } from "./components/ui/sonner";

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <div className="h-full flex flex-col">
            <OfflineBadge />
            <div className="flex-1 min-h-0">
              <RouterProvider router={router} />
            </div>
          </div>
          <SwUpdateToast />
          <InstallPrompt />
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}