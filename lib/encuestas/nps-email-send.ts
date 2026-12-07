import { isResendConfigured, sendResendEmailServer } from '@/lib/email/resend-server';
import {
  buildNpsEmailHtml,
  buildNpsEmailPlain,
  buildNpsEmailSubject,
  NPS_ENCARGADO_EMAIL,
  type NpsSurveyFormValues,
  type NpsTipoCliente,
} from '@/lib/encuestas/nps-survey';

export interface SendNpsEmailParams {
  values: NpsSurveyFormValues;
  formsId: string;
  tipoCliente: NpsTipoCliente;
  surveyorEmail: string;
}

export async function sendNpsNotificationEmails(
  params: SendNpsEmailParams
): Promise<{ sent: boolean; skipped: boolean }> {
  if (!isResendConfigured()) {
    return { sent: false, skipped: true };
  }

  const subject = buildNpsEmailSubject({
    formsId: params.formsId,
    servicio: params.values.servicio || '—',
    cliente: params.values.cliente,
    nps: params.values.nps ?? 0,
    tipoCliente: params.tipoCliente,
  });

  const html = buildNpsEmailHtml({
    values: params.values,
    formsId: params.formsId,
    tipoCliente: params.tipoCliente,
    surveyorEmail: params.surveyorEmail,
  });

  const text = buildNpsEmailPlain({
    values: params.values,
    formsId: params.formsId,
    tipoCliente: params.tipoCliente,
    surveyorEmail: params.surveyorEmail,
  });

  const recipients = [params.surveyorEmail, NPS_ENCARGADO_EMAIL].filter(Boolean);
  const sent = await sendResendEmailServer({ to: recipients, subject, html, text });
  return { sent, skipped: false };
}