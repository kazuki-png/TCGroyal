import {beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({create:vi.fn(),signup:vi.fn(),exchange:vi.fn()}));
vi.mock('../../../mobile/node_modules/react-native-url-polyfill/auto.js',()=>({}));vi.mock('../../../mobile/src/native-auth-random',()=>({}));
vi.mock('../../../mobile/node_modules/react-native/index.js',()=>({Platform:{OS:'web'},AppState:{currentState:'inactive',addEventListener:vi.fn()}}));
vi.mock('../../../mobile/src/secure-storage',()=>({WHEN_UNLOCKED_THIS_DEVICE_ONLY:0}));
vi.mock('../../../mobile/node_modules/expo-crypto/build/Crypto.js',()=>({randomUUID:()=> 'fixture',digestStringAsync:vi.fn(),CryptoDigestAlgorithm:{SHA256:'sha'},CryptoEncoding:{BASE64:'base64'}}));
vi.mock('../../../mobile/src/supabase-config',()=>({SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'publishable-test',AUTH_REDIRECT_URL:'http://localhost:3000/'}));
vi.mock('../../../mobile/node_modules/@supabase/supabase-js/dist/index.mjs',()=>({processLock:vi.fn(),createClient:mocks.create}));
beforeEach(()=>{vi.resetModules();vi.clearAllMocks();mocks.create.mockReturnValue({auth:{signUp:mocks.signup,exchangeCodeForSession:mocks.exchange}});mocks.signup.mockResolvedValue({error:null});mocks.exchange.mockResolvedValue({error:null});vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({mailer_autoconfirm:false})}));});
it('uses a nonpersistent confirmation-only signup while normal login retains PKCE',async()=>{
 const auth=await import('../../../mobile/src/supabase-auth');await auth.signupWithConfirmation('fixture@example.invalid','Abcd123!');
 expect(mocks.create.mock.calls[0][2].auth).toMatchObject({flowType:'pkce',persistSession:true});
 expect(mocks.create.mock.calls[1][2].auth).toMatchObject({flowType:'implicit',persistSession:false,detectSessionInUrl:false});
 expect(mocks.signup).toHaveBeenCalledWith({email:'fixture@example.invalid',password:'Abcd123!',options:{emailRedirectTo:'http://localhost:3000/'}});
});
it('clears signup link tokens without exchanging a missing verifier or signing in',async()=>{
 const auth=await import('../../../mobile/src/supabase-auth');const history=vi.spyOn(window.history,'replaceState').mockImplementation(()=>{});
 expect(await auth.handleSupabaseAuthLink('http://localhost:3000/#type=signup&access_token=fixture&refresh_token=fixture')).toBe(true);
 expect(mocks.exchange).not.toHaveBeenCalled();expect(history).toHaveBeenCalledWith(null,'','http://localhost:3000/');history.mockRestore();
 expect(await auth.handleSupabaseAuthLink('https://foreign.example/#type=signup&access_token=fixture')).toBe(false);
 expect(auth.supabaseAuthError({code:'pkce_code_verifier_not_found'})).not.toContain('PKCE');
});
