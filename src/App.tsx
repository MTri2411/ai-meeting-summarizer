import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Toaster } from './components/ui/Toaster';
import { ensureCompanyProfile } from './db/database';

ensureCompanyProfile();

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
      <Toaster />
    </ErrorBoundary>
  );
}
