import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {HomeScreen} from '../src/ui/CatalogScreens';
import {MediaStore} from '../src/core/mediaStore';
import {demoMedia} from '../src/core/demo';

const mockDetail=jest.fn(),mockTmdb=jest.fn(),mockValues=new Map<string,string>();
const mockStore=new MediaStore({getString:key=>mockValues.get(key),set:(key,value)=>{mockValues.set(key,value);}});
const mockSource={id:'legacy',name:'旧站',type:'macCmsApi',baseUrl:'https://example.test/api',enabled:true,isDefault:true};
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({categories:async()=>[],listPage:async()=>({items:[],page:1,hasMore:false}),detail:(...args:unknown[])=>mockDetail(...args)}))}));
jest.mock('../src/core/catalog',()=>({Catalog:jest.fn().mockImplementation(()=>({page:async()=>({items:[],page:1,hasMore:false})}))}));
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>[mockSource],defaultSource:()=>mockSource},sourceGroups:{list:()=>[]},homeRailCache:{read:()=>[],save:()=>{}},get mediaStore(){return mockStore;}}));
jest.mock('../src/ui/AdultAccess',()=>({useAdultAccess:()=>({visible:false,hideHistory:true})}));
jest.mock('../src/ui/CircularLoadingIndicator',()=>({CircularLoadingIndicator:()=>null}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{loadCachedForMedia:(...args:unknown[])=>mockTmdb(...args)}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));

test('首页恢复缺少快照的旧续播记录，并保留播放位置',async()=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();const media={...demoMedia[0],id:'legacy:42',sourceId:'legacy',sourceName:'旧站',remoteId:'42',title:'旧记录影片'};
 mockStore.saveProgress({mediaId:media.id,episodeId:'ep1',positionMs:3000,durationMs:10000,updatedAt:1,isHidden:false});mockDetail.mockResolvedValue(media);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});
 expect(tree.root.findByProps({accessibilityLabel:'继续观看 旧记录影片'})).toBeTruthy();expect(mockStore.history()[0].value.positionMs).toBe(3000);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});


test('恢复旧续播后，首页首部影片使用已缓存的 TMDB 海报',async()=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();mockTmdb.mockReset().mockResolvedValue({posterUrl:'file:///cache/legacy-poster.jpg'});const media={...demoMedia[0],id:'legacy:42',sourceId:'legacy',sourceName:'旧站',remoteId:'42',title:'旧记录影片'};
 mockStore.saveProgress({mediaId:media.id,positionMs:3000,durationMs:10000,updatedAt:1,isHidden:false});mockDetail.mockResolvedValue(media);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});
 expect(mockTmdb).toHaveBeenCalledWith(media);expect(tree.root.findByProps({accessibilityLabel:'继续观看 旧记录影片'}).findByType(require('../src/ui/MediaImage').MediaImage).props.uri).toBe('file:///cache/legacy-poster.jpg');
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('首页离线恢复内置影片的旧续播记录',async()=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();mockTmdb.mockReset().mockResolvedValue(null);
 mockStore.saveProgress({mediaId:'afterglow',positionMs:3000,durationMs:10000,updatedAt:1,isHidden:false});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});
 expect(tree.root.findByProps({accessibilityLabel:'继续观看 余晖计划'})).toBeTruthy();expect(mockDetail).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});
