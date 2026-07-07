import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Toaster } from './components/ui/Toaster';
import { ensureCompanyProfile, ensureOrgSeed } from './db/database';

ensureCompanyProfile();
ensureOrgSeed();

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
      <Toaster />
    </ErrorBoundary>
  );
}
