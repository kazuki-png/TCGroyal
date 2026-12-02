import {Platform} from 'react-native';
import {DEFAULT_PREVIEW_URL} from './remembered-access';
import {mobileFetch} from './mobile-fetch';
export async function guestCatalog<T>(body:Record<string,unknown>,signal?:AbortSignal):Promise<T>{
 const origin=Platform.OS==='web'?window.location.origin:new URL(DEFAULT_PREVIEW_URL).origin;
 const response=await mobileFetch(`${origin}/api/lending/guest-catalog`,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body),signal});
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('検索サービスに接続できません。時間をおいてお試しください。');
 const data=await response.json();if(!response.ok)throw Error(typeof data.error==='string'?data.error:'検索できませんでした。');return data;
}
