import {beforeEach,describe,expect,it,vi} from 'vitest'
vi.mock('server-only',()=>({}))
const mocks=vi.hoisted(()=>({access:vi.fn(),rpc:vi.fn(),client:vi.fn(),estimate:vi.fn()}))
vi.mock('@/lib/lending/api-guard',()=>({lendingAccess:mocks.access,lendingJson:(value:unknown,status=200)=>Response.json(value,{status}),boundedBody:async(request:Request)=>Buffer.from(await request.text())}))
vi.mock('@/lib/lending/bundle-estimate',()=>({estimateBundle:mocks.estimate}))
vi.mock('@/lib/lending/workflow-client',()=>({createWorkflowClient:mocks.client}))
import {GET,POST} from '@/app/api/lending/support-cases/route'
const actor='10000000-0000-4000-8000-000000000001',id='20000000-0000-4000-8000-000000000001',key='30000000-0000-4000-8000-000000000001'
const draft={reason:'other',cardName:'PSA10カード',cardNumber:'',condition:'',notes:'',requestedAmount:''}
const request=(body:unknown)=>new Request('https://preview.example/api/lending/support-cases',{method:'POST',body:JSON.stringify(body)})
beforeEach(()=>{vi.clearAllMocks();mocks.access.mockResolvedValue({id:actor,role:'customer'});mocks.client.mockReturnValue({rpc:mocks.rpc});mocks.rpc.mockResolvedValue({data:{id,reference:'TR-123456ABCDEF'},error:null})})
describe('tracked support case API',()=>{
 it('binds an admin using the user app to their own verified account',async()=>{
  mocks.access.mockResolvedValue({id:actor,role:'admin'})
  const body={action:'create',draft,consent:true,psa10Confirmed:true,key}
  expect((await POST(request(body))).status).toBe(200)
  expect(mocks.rpc).toHaveBeenCalledWith('lending_support_create',{p_actor:actor,p_input:{...draft,consent:true,psa10Confirmed:true,userId:actor},p_key:key})
  expect((await POST(request(body))).status).toBe(200)
  expect(mocks.rpc.mock.calls[0]).toEqual(mocks.rpc.mock.calls[1])
 })
 it('preserves explicit staff intake and member assignment',async()=>{
  mocks.access.mockResolvedValue({id:actor,role:'admin'})
  for(const fields of [{contactLabel:'LINE受付'},{userId:id,contactLabel:''}]){
   expect((await POST(request({action:'create',draft,consent:true,psa10Confirmed:true,key,...fields}))).status).toBe(200)
   expect(mocks.rpc).toHaveBeenLastCalledWith('lending_support_create',{p_actor:actor,p_input:{...draft,consent:true,psa10Confirmed:true,...fields},p_key:key})
  }
 })
 it('binds creation to the verified caller, requires consent and keeps the retry key',async()=>{
  expect((await POST(request({action:'create',draft,consent:true,psa10Confirmed:true,key}))).status).toBe(200)
  expect(mocks.rpc).toHaveBeenCalledWith('lending_support_create',{p_actor:actor,p_input:{...draft,consent:true,psa10Confirmed:true},p_key:key})
  expect((await POST(request({action:'create',draft,key}))).status).toBe(400)
 })
 it('rejects customer attempts to assign another owner or to perform staff updates before contacting the database',async()=>{
  for(const body of [{action:'create',draft,consent:true,psa10Confirmed:true,key,userId:id},{action:'offer',caseId:id,version:1,key,payload:{amountJpy:100000,valuationJpy:200000,message:'fake admin'}},{action:'link',caseId:id,version:1,key,payload:{userId:id}}])expect((await POST(request(body))).status).toBe(403)
  expect(mocks.client).not.toHaveBeenCalled()
 })
 it('rejects non-PSA10 or unconfirmed applications before pricing and persistence',async()=>{
  const item={id:key,name:'カード',cardNumber:'001',quantity:1,grade:'PSA9',condition:'',source:'manual',productId:null,cardUid:null};
  expect((await POST(request({action:'create',draft,consent:true,key}))).status).toBe(422);
  expect((await POST(request({action:'create',draft:{...draft,items:[item]},consent:true,psa10Confirmed:true,key}))).status).toBe(422);
  expect(mocks.estimate).not.toHaveBeenCalled();
  expect(mocks.client).not.toHaveBeenCalled();
 })
 it('scopes reads server-side and returns only bounded searches',async()=>{
  expect((await GET(new Request('https://preview.example/api/lending/support-cases?search=TR-123'))).status).toBe(200)
  expect(mocks.rpc).toHaveBeenCalledWith('lending_customer_cases',{p_actor:actor,p_search:'TR-123'})
  expect((await GET(new Request('https://preview.example/api/lending/support-cases?search='+ 'a'.repeat(101)))).status).toBe(400)
 })
 it('does not invoke business RPCs without authentication',async()=>{
  mocks.access.mockResolvedValue(Response.json({error:'login'},{status:401}))
  expect((await POST(request({action:'create',draft,consent:true,psa10Confirmed:true,key}))).status).toBe(401)
  expect(mocks.client).not.toHaveBeenCalled()
 })
})

it('enforces the server quote ceiling and allows a manual basket above the old consultation limit',async()=>{
 const item={id:key,name:'カード',cardNumber:'001',quantity:1,grade:'PSA10',condition:'',source:'snkrdunk',productId:'123',cardUid:null};
 const body={action:'create',draft:{...draft,items:[item],requestedAmount:'20000000'},consent:true,psa10Confirmed:true,key};
 mocks.estimate.mockResolvedValue({amountJpy:10000,expiresAt:'2099-01-01'});
 expect((await POST(request(body))).status).toBe(422);expect(mocks.rpc).not.toHaveBeenCalled();
 mocks.estimate.mockResolvedValue({amountJpy:null,expiresAt:'2099-01-01'});
 expect((await POST(request(body))).status).toBe(200);
});

it('persists only the server-calculated application estimate',async()=>{
 const item={id:key,name:'カード',cardNumber:'001',quantity:1,grade:'PSA10',condition:'',source:'snkrdunk',productId:'123',cardUid:null};
 const estimate={valuationJpy:1051740,amountJpy:315522,lines:[],calculatedAt:'2026-11-21T00:00:00Z',expiresAt:'2099-01-01'};
 mocks.estimate.mockResolvedValue(estimate);
 const body={action:'create',draft:{...draft,items:[item]},consent:true,psa10Confirmed:true,key};
 expect((await POST(request(body))).status).toBe(200);
 expect(mocks.rpc).toHaveBeenCalledWith('lending_support_create',expect.objectContaining({p_input:expect.objectContaining({applicationEstimate:estimate})}));
 mocks.rpc.mockClear();
 expect((await POST(request({...body,applicationEstimate:{valuationJpy:1}}))).status).toBe(400);
 expect(mocks.rpc).not.toHaveBeenCalled();
});
