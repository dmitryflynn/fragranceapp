export type Offer={id:string;title:string;description:string;price:string};
export const billingAvailable=false;
export async function getOffers(_userId:string):Promise<Offer[]>{return [];}
export async function purchase(_userId:string,_id:string):Promise<void>{throw new Error('Store purchases are available in the configured iOS or Android app.');}
export async function restore(_userId:string):Promise<void>{throw new Error('Restore purchases from the iOS or Android app.');}
