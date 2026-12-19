export const TEST_APK = {
  version: '1.33.0',
  fileName: 'TCG-ROYAL-Preview-v1.33.0-arm64-20261219-r2.apk',
  sizeBytes: 32849133,
  sha256: 'a5e1c7d1cc442b0b0a80b8d68deba251d480bc181bb530e0cdcd62e2c679eee2',
} as const;

// A finite, private-object link. Never mint an anonymous permanent download capability.
export function getTestApkDownload(now=Date.now()):{url:string;expiresAt:number}|null {
 try {
  const value=JSON.parse(process.env.LENDING_TEST_APK_DOWNLOAD_JSON??'null');
  if(!value||typeof value.url!=='string'||!Number.isFinite(value.expiresAt)||value.expiresAt<=now)return null;
  const url=new URL(value.url);
  if(url.origin!=='https://mkmkkkdserlcaycknuxp.supabase.co'||url.username||url.password||
   url.pathname!=='/storage/v1/object/sign/lending-test-apk-private/'+TEST_APK.fileName||!url.searchParams.get('token'))return null;
  return {url:url.toString(),expiresAt:value.expiresAt};
 }catch{return null;}
}
