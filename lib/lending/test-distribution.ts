export const TEST_APK = {
  version: '1.33.1',
  fileName: 'TCG-ROYAL-Preview-v1.33.1-arm64-20261221.apk',
  sizeBytes: 32850749,
  sha256: '6891c260696a617fb6c7f3d59231df57171db834bebc1aeac6a371399abb3df4',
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
