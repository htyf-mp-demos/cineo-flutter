import React,{createContext,useContext,useEffect,useState} from 'react';
import {AdultSettingsStore,adultAccessAllowed,canConfirmAdultAccess,type AdultSettings} from '../core/adultSettings';
import type {PinResult} from '../core/appLock';
import {storage} from '../core/storage';
import {useAppLock} from './AppLock';
const store=new AdultSettingsStore(storage);
interface Access {visible:boolean;hideHistory:boolean;enable:(pin:string,isCurrent:()=>boolean)=>Promise<PinResult>;hide:()=>void;setHideHistory:(value:boolean)=>void}
const unavailable:Access={visible:false,hideHistory:true,enable:async()=>{throw Error('应用锁尚未接入');},hide:()=>{throw Error('应用锁尚未接入');},setHideHistory:()=>{throw Error('应用锁尚未接入');}};
const AdultContext=createContext<Access>(unavailable);
export const useAdultAccess=()=>useContext(AdultContext);
export function AdultAccessProvider({children,settings=store}:{children:React.ReactNode;settings?:AdultSettingsStore}){
 const {controller,state}=useAppLock(),[value,setValue]=useState<AdultSettings>(()=>settings.read());
 useEffect(()=>{setValue(settings.read());return settings.subscribe(()=>setValue(settings.read()));},[settings]);
 const visible=adultAccessAllowed(value,state);
 const enable=async(pin:string,isCurrent:()=>boolean):Promise<PinResult>=>{if(!controller||!canConfirmAdultAccess(controller.snapshot()))throw Error('应用锁尚未准备');const result=await controller.verifyPin(pin);if(result.status==='success'&&isCurrent()&&canConfirmAdultAccess(controller.snapshot()))settings.setVisible(true);return result;};
 return <AdultContext.Provider value={{visible,hideHistory:value.hideAdultHistory,enable,hide:()=>settings.setVisible(false),setHideHistory:next=>{if(!visible)throw Error('请先启用成人标记');settings.setHideHistory(next);}}}>{children}</AdultContext.Provider>;
}
