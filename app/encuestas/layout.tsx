import { AppShell } from '@/components/layout/app-shell';

export default function EncuestasLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AppShell
      breadcrumbs={[
        { label: 'Inicio', href: '/dashboard' },
        { label: 'Encuestas' },
      ]}
    >
      {children}
    </AppShell>
  );
}
