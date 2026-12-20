/** 初始化失败后的下一次尝试；有代理时重试三次后使用原地址一次。 */
export function nextPlaybackAttempt(urls:string[],index:number,attempt:number):{index:number;attempt:number}|null {if(index===0&&urls.length>1&&attempt<3)return {index,attempt:attempt+1};if(index+1<urls.length)return {index:index+1,attempt:1};return null;}
