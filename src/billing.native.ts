import {Platform} from 'react-native';
import Purchases,{PurchasesPackage} from 'react-native-purchases';
export type Offer={id:string;title:string;description:string;price:string};
const key=Platform.OS==='ios'?process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY:process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
export const billingAvailable=!!key;
let currentUser:string|undefined;
let packages:PurchasesPackage[]=[];
async function setup(userId:string){if(!key)throw new Error('App-store billing has not been configured.');if(!currentUser){Purchases.configure({apiKey:key,appUserID:userId});currentUser=userId;}else if(currentUser!==userId){await Purchases.logIn(userId);currentUser=userId;}}
export async function getOffers(userId:string):Promise<Offer[]>{await setup(userId);packages=(await Purchases.getOfferings()).current?.availablePackages??[];return packages.map(p=>({id:p.identifier,title:p.product.title,description:p.product.description,price:p.product.priceString}));}
export async function purchase(userId:string,id:string){await setup(userId);const item=packages.find(p=>p.identifier===id);if(!item)throw new Error('This offer is no longer available. Reload the offers.');await Purchases.purchasePackage(item);}
export async function restore(userId:string){await setup(userId);await Purchases.restorePurchases();}
