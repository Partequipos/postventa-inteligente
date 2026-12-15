import { AppShell } from '@/components/layout/app-shell';

export default function InsumosLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AppShell
      breadcrumbs={[
        { label: 'Inicio', href: '/dashboard' },
        { label: 'Insumos' },
      ]}
    >
      {children}
    </AppShell>
  );
}
