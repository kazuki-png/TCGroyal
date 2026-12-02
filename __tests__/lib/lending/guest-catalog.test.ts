// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
vi.mock('server-only',()=>({}));
const mocks=vi.hoisted(()=>({enabled:vi.fn(),origin:vi.fn(),rate:vi.fn(),search:vi.fn(),estimate:vi.fn()}));
vi.mock('@/lib/lending/local-config',()=>({isLendingEnabled:mocks.enabled,isSameOriginRequest:mocks.origin}));
vi.mock('@/lib/lending/workflow-client',()=>({checkWorkflowRateLimit:mocks.rate}));
vi.mock('@/lib/lending/discovery',()=>({discoverCards:mocks.search}));
vi.mock('@/lib/lending/bundle-estimate',()=>({estimateBundle:mocks.estimate}));
import {POST} from '@/app/api/lending/guest-catalog/route';
const request=(body:unknown)=>new Request('https://preview.example/api/lending/guest-catalog',{method:'POST',body:JSON.stringify(body)});
const item={id:'00000000-0000-4000-8000-000000000001',name:'ピカチュウ',cardNumber:'150/XY-P',quantity:1,grade:'PSA10',condition:'',source:'snkrdunk',productId:'123',cardUid:null};
beforeEach(()=>{vi.clearAllMocks();mocks.enabled.mockReturnValue(true);mocks.origin.mockReturnValue(true);mocks.rate.mockResolvedValue({allowed:true});mocks.search.mockResolvedValue({cards:[]});mocks.estimate.mockResolvedValue({amountJpy:100000})});
it('allows discovery and a single-card estimate without a user session',async()=>{expect((await POST(request({action:'discover',query:'ピカチュウ'}))).status).toBe(200);expect((await POST(request({action:'quote_bundle',items:[item]}))).status).toBe(200);expect(mocks.estimate).toHaveBeenCalledWith([item])});
it('rejects submission, multi-card requests and unsupported environments',async()=>{expect((await POST(request({action:'submit',assessmentId:item.id,key:item.id,consent:true,requestedAmount:'',notes:''}))).status).toBe(401);expect((await POST(request({action:'quote_bundle',items:[{...item,quantity:2}]}))).status).toBe(400);mocks.enabled.mockReturnValue(false);expect((await POST(request({action:'discover',query:'x'}))).status).toBe(503);expect(mocks.estimate).not.toHaveBeenCalled()});
it('stops external API work for wrong origins or exhausted quotas',async()=>{mocks.origin.mockReturnValue(false);expect((await POST(request({action:'discover',query:'x'}))).status).toBe(403);mocks.origin.mockReturnValue(true);mocks.rate.mockResolvedValue({allowed:false});expect((await POST(request({action:'discover',query:'x'}))).status).toBe(429);expect(mocks.search).not.toHaveBeenCalled()});
