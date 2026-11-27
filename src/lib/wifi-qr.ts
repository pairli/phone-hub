import QRCode from 'qrcode';
import type { WifiSecurityType } from '@/types';

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiQrPayload(
  ssid: string,
  password: string,
  securityType: WifiSecurityType = 'WPA'
): string {
  const s = escapeWifiField(ssid);
  const p = securityType === 'nopass' ? '' : escapeWifiField(password);
  return `WIFI:T:${securityType};S:${s};P:${p};;`;
}

export async function generateWifiQrDataUrl(
  ssid: string,
  password: string,
  securityType: WifiSecurityType = 'WPA'
): Promise<string> {
  const payload = buildWifiQrPayload(ssid, password, securityType);
  return QRCode.toDataURL(payload, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#09090b',
      light: '#ffffff',
    },
  });
}
