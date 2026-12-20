import {useEffect,useState} from 'react';
import {Keyboard,Platform,useWindowDimensions} from 'react-native';

/** 键盘出现时缩短页内弹层，让底部操作留在键盘上方。 */
export function useDialogHeight():{height:number;keyboardHeight:number} {
 const {height}=useWindowDimensions();
 const [keyboardHeight,setKeyboardHeight]=useState(0);
 useEffect(()=>{
  if(Platform.OS!=='ios')return;
  const show=Keyboard.addListener('keyboardWillShow',event=>setKeyboardHeight(Math.max(0,event.endCoordinates.height)));
  const hide=Keyboard.addListener('keyboardWillHide',()=>setKeyboardHeight(0));
  return()=>{show.remove();hide.remove();};
 },[]);
 return {height:Math.min(560,Math.max(220,height-keyboardHeight-160)),keyboardHeight};
}
