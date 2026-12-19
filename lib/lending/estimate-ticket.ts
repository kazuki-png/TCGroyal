import 'server-only'
import {createHmac,timingSafeEqual} from 'node:crypto'
import type {CollateralItem} from './collateral-types'
import type {BundleEstimate} from './bundle-estimate-types'

// Bind a short-lived quote to the customer and the ordered input used in pricing.
// Certification numbers and free-text notes do not affect a PSA10 price.
function signature(secret:string,actor:string,items:CollateralItem[],payload:string){
 const lines=items.map(i=>[i.id,i.source,i.productId,i.cardUid,i.name,i.cardNumber,i.grade,i.quantity])
 return createHmac('sha256',secret).update(JSON.stringify(['lending-quote-v1',actor,lines,payload])).digest()
}
export function issueEstimateTicket(actor:string,items:CollateralItem[],estimate:BundleEstimate){
 const secret=process.env.LENDING_PREVIEW_SESSION_SECRET
 if(!secret||estimate.temporarilyUnavailable)return undefined
 const payload=Buffer.from(JSON.stringify(estimate)).toString('base64url')
 return payload+'.'+signature(secret,actor,items,payload).toString('base64url')
}
export function readEstimateTicket(actor:string,items:CollateralItem[],ticket:string):BundleEstimate|null{
 const secret=process.env.LENDING_PREVIEW_SESSION_SECRET
 if(!secret)return null
 const [payload,mac,...extra]=ticket.split('.')
 if(!payload||!mac||extra.length)return null
 const actual=Buffer.from(mac,'base64url'),expected=signature(secret,actor,items,payload)
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return null
 const estimate:BundleEstimate=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'))
 return Date.parse(estimate.expiresAt)>Date.now()?estimate:null
}
