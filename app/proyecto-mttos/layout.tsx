import { AppShell } from '@/components/layout/app-shell';

export default function ProyectoMttosLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AppShell
      breadcrumbs={[
        { label: 'Inicio', href: '/dashboard' },
        { label: 'Proyector Mttos' },
      ]}
    >
      {children}
    </AppShell>
  );
}
