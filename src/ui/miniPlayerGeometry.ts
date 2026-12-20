/** 与原播放器一致，浮窗以视频宽高比布局，四周保留 12 点边距。 */
export type Point={x:number;y:number};
export type MiniViewport={width:number;height:number};
export type MiniLayout=Point&{width:number;height:number;scale:number};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
export function miniPlayerLayout(viewport:MiniViewport,aspect:number,scale:number,offset?:Point|null):MiniLayout {
 const availableWidth=Math.max(1,viewport.width-24),baseWidth=Math.min(340,availableWidth),maxScale=availableWidth/baseWidth;
 const actualScale=clamp(Number.isFinite(scale)?scale:1,.65,maxScale),width=baseWidth*actualScale;
 const ratio=Number.isFinite(aspect)&&aspect>0?aspect:16/9,height=width/ratio;
 const maxX=Math.max(12,viewport.width-width-12),maxY=Math.max(12,viewport.height-height-12);
 return {width,height,scale:actualScale,x:clamp(offset?.x??viewport.width-width-16,12,maxX),y:clamp(offset?.y??viewport.height-height-104,12,maxY)};
}
export function resizeMiniPlayer(viewport:MiniViewport,aspect:number,start:MiniLayout,startFocal:Point,currentFocal:Point,scaleFactor:number):MiniLayout {
 return miniPlayerLayout(viewport,aspect,start.scale*scaleFactor,{x:start.x+currentFocal.x-startFocal.x,y:start.y+currentFocal.y-startFocal.y});
}
export function maximizeMiniPlayer(viewport:MiniViewport,aspect:number,current:MiniLayout):MiniLayout {
 const result=miniPlayerLayout(viewport,aspect,(Math.max(1,viewport.width-24))/Math.min(340,Math.max(1,viewport.width-24)),current);
 return miniPlayerLayout(viewport,aspect,result.scale,{x:(viewport.width-result.width)/2,y:current.y});
}
