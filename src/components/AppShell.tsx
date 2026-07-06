import { Sidebar } from './Sidebar';
import { Modals } from './Modals';
import { Workspace } from '../features/workspace/Workspace';

export function AppShell() {
  return (
    <div className="app-bg min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-[1500px]">
        <Sidebar />
        <Workspace />
      </div>
      <Modals />
    </div>
  );
}
