import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {BackHandler} from 'react-native';
import {DetailsSeasonMenu,seasonMenuLayout} from '../src/ui/DetailsEpisodes';

const viewport={width:400,height:800};
test('季数浮层靠近按钮，空间不足时向上展开并限制高度',()=>{
 expect(seasonMenuLayout({x:20,y:300,width:360,height:60},viewport,3,null)).toEqual({left:20,top:360,width:360,height:144});
 expect(seasonMenuLayout({x:20,y:700,width:360,height:60},viewport,20,null)).toEqual({left:20,top:460,width:360,height:240});
 const small=seasonMenuLayout({x:20,y:90,width:500,height:60},{width:200,height:200},20,null);
 expect(small.left).toBe(8);expect(small.width).toBe(184);expect(small.top).toBeGreaterThanOrEqual(8);expect(small.top+small.height).toBeLessThanOrEqual(192);
});
test('浮层与胶囊相交时避开胶囊，横向不相交时保持原位',()=>{
 const anchor={x:20,y:20,width:360,height:40},capsule={left:300,right:390,top:50,bottom:90};
 const layout=seasonMenuLayout(anchor,viewport,3,capsule);expect(layout.top).toBeGreaterThanOrEqual(98);
 expect(seasonMenuLayout({...anchor,width:100},viewport,3,capsule).top).toBe(60);
 const between=seasonMenuLayout({x:20,y:200,width:360,height:60},viewport,2,{left:300,right:390,top:300,bottom:350});expect(between).toEqual({left:20,top:104,width:360,height:96});
});
test('系统返回键关闭季数浮层',()=>{
 let back:Parameters<typeof BackHandler.addEventListener>[1]=()=>false;const remove=jest.fn();const listener=jest.spyOn(BackHandler,'addEventListener').mockImplementation((_,handler)=>{back=handler;return {remove};});const close=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;
 ReactTestRenderer.act(()=>{tree=ReactTestRenderer.create(<DetailsSeasonMenu anchor={{x:20,y:200,width:300,height:60}} viewport={viewport} capsule={null} seasons={[1,2]} onClose={close} onSelect={jest.fn()}/>);});
 expect(back({} as never)).toBe(true);expect(close).toHaveBeenCalledTimes(1);ReactTestRenderer.act(()=>tree.unmount());expect(remove).toHaveBeenCalled();listener.mockRestore();
});
