import {miniSpeedMenuLayout} from '../src/ui/MiniPlayerOverlay';

test('倍速菜单随选中项对齐，并限制在页面内而非浮窗内',()=>{
 const viewport={width:400,height:800};
 const mini={x:44,y:504.75,width:340,height:191.25,scale:1};
 const normal=miniSpeedMenuLayout(mini,viewport,1);
 expect(normal).toEqual({left:190,top:398.75,width:112,height:304});
 const slow=miniSpeedMenuLayout({...mini,y:12},viewport,.5);
 expect(slow.top).toBe(8);
 const fast=miniSpeedMenuLayout({...mini,x:12,y:700},viewport,2);
 expect(fast.top).toBeGreaterThanOrEqual(8);
 expect(fast.top+fast.height).toBeLessThanOrEqual(viewport.height-8);
 const compact=miniSpeedMenuLayout({x:12,y:12,width:176,height:99,scale:1},{width:200,height:200},1);
 expect(compact.height).toBe(184);
 expect(compact.top+compact.height).toBeLessThanOrEqual(192);
});
