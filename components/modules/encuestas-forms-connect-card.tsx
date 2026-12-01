'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, Link2, PlugZap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function resolveAppBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/$/, '');
  }
  return (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');
}

/**
 * Segunda vía de carga: conexión automática Microsoft Forms → webhook → BD.
 */
export function EncuestasFormsConnectCard() {
  const [copied, setCopied] = useState(false);
  const webhookUrl = useMemo(
    () => `${resolveAppBaseUrl()}/api/encuestas/forms-webhook`,
    []
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      toast.success('URL del webhook copiada');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('No se pudo copiar la URL');
    }
  };

  return (
    <Card className="shadow-sm border-[#7c3aed]/25 bg-[#7c3aed]/5">
      <CardHeader className="py-3 pb-2">
        <div className="flex items-center gap-2">
          <PlugZap className="h-4 w-4 text-[#7c3aed]" />
          <CardTitle className="text-sm">Opción 2 · Carga automática (Microsoft Forms)</CardTitle>
        </div>
        <p className="text-xs text-muted-foreground pt-1">
          Conecte el Forms con Power Automate para que cada respuesta se guarde sola en
          <span className="font-medium text-foreground"> Encuestas realizadas</span>, sin
          subir Excel.
        </p>
      </CardHeader>
      <CardContent className="space-y-3 pt-0 pb-4">
        <div className="rounded-md border bg-white px-3 py-2">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1 flex items-center gap-1">
            <Link2 className="h-3 w-3" />
            URL del webhook
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="text-[11px] break-all flex-1 min-w-0">{webhookUrl}</code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs shrink-0"
              onClick={() => void handleCopy()}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 mr-1" />
              )}
              Copiar
            </Button>
          </div>
        </div>

        <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal pl-4">
          <li>
            En Vercel cree la variable{' '}
            <code className="text-[11px] text-foreground">ENCUESTAS_FORMS_WEBHOOK_SECRET</code>{' '}
            (token largo) y redespliegue.
          </li>
          <li>
            En Power Automate: trigger{' '}
            <span className="font-medium text-foreground">
              When a new response is submitted
            </span>{' '}
            (Microsoft Forms) → acción{' '}
            <span className="font-medium text-foreground">Get response details</span>.
          </li>
          <li>
            Añada HTTP <span className="font-medium text-foreground">POST</span> a la URL de
            arriba con cabecera{' '}
            <code className="text-[11px] text-foreground">
              Authorization: Bearer &lt;ENCUESTAS_FORMS_WEBHOOK_SECRET&gt;
            </code>{' '}
            (o <code className="text-[11px]">x-encuestas-webhook-secret</code>).
          </li>
          <li>
            Body JSON: incluya <code className="text-[11px]">responseId</code> /{' '}
            <code className="text-[11px]">ID</code> y los campos del Forms (Cliente,
            Descripcion/OTT, NPS, Sede, etc.). Si usa «Get response details», puede enviar el
            objeto completo o un mapa <code className="text-[11px]">answers</code>.
          </li>
          <li>
            Al guardar, si <code className="text-[11px]">Descripcion</code> es una OTT
            numérica, la oportunidad pasa a estado{' '}
            <span className="font-medium text-foreground">encuestada</span>.
          </li>
        </ol>

        <p className="text-[11px] text-muted-foreground">
          Opción 1 (Excel) sigue disponible. La automática no reemplaza la plantilla; ambas
          escriben en la misma tabla <code className="text-[11px]">encuestas_realizadas</code>.
        </p>
      </CardContent>
    </Card>
  );
}
