import {DramaScreen,DramaSettingsScreen,DramaEpisodesScreen,DramaDetailScreen} from './ui/DramaScreens';
import {dramaSettings} from './platform/drama';
import {PhoneSearchAssist} from './ui/PhoneSearchAssist';
import React, {useEffect,useState} from 'react';
import {NavigationContainer} from '@react-navigation/native';
import {createStackNavigator} from '@react-navigation/stack';
import {SafeAreaProvider, SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {AppState} from 'react-native';
import {SourceEditorScreen, SourceGroupsScreen, SourceImportScreen, SourcesScreen, type Routes} from './ui/Sources';
import {CategoryBrowseScreen, DetailsScreen, HomeScreen, LibraryScreen, PlayerScreen, PlayerView, SettingsScreen, TmdbSettingsScreen} from './ui/CatalogScreens';
import {FiltersScreen} from './ui/Filters';
import {EpisodeLibraryScreen} from './ui/EpisodeLibrary';
import {DownloadGroupScreen,DownloadSettingsScreen,DownloadsScreen} from './ui/Downloads';
import {TmdbCacheSettingsScreen} from './ui/TmdbCacheSettings';
import {downloads} from './platform/downloads';
import {ScreenOriginProvider, WindowOriginProvider} from './ui/CapsuleAware';
import {PlayerHost} from './ui/PlayerHost';
import {hubSession} from './platform/hub';
import {HubSettingsScreen} from './ui/HubSettings';
import {ReleasesScreen,ReleaseWebScreen} from './ui/Releases';
import {AppLockGate,AppLockScreen} from './ui/AppLock';
import {AdultAccessProvider} from './ui/AdultAccess';
import {appLockController,appLockRequiredWithoutBridge} from './platform/appLock';
import {releaseService} from './platform/releases';
import {sourceStore} from './core/storage';
const Stack=createStackNavigator<Routes>();
function withScreenOrigin<P extends object>(Screen:React.ComponentType<P>,fullBleed=false):React.ComponentType<P>{return function ScreenWithOrigin(props:P){const content=<ScreenOriginProvider topInsetApplied={!fullBleed}><Screen {...props}/></ScreenOriginProvider>;return fullBleed?content:<SafeAreaView edges={['top']} style={{flex:1,backgroundColor:'#000'}}>{content}</SafeAreaView>;};}
const OriginDrama=withScreenOrigin(DramaScreen,false);
const OriginDramaSettings=withScreenOrigin(DramaSettingsScreen,false);
const OriginDramaEpisodes=withScreenOrigin(DramaEpisodesScreen,false);
const OriginDramaDetail=withScreenOrigin(DramaDetailScreen,true);
const OriginHome=withScreenOrigin(HomeScreen),OriginSources=withScreenOrigin(SourcesScreen),OriginSourceEditor=withScreenOrigin(SourceEditorScreen),OriginSourceImport=withScreenOrigin(SourceImportScreen),OriginSourceGroups=withScreenOrigin(SourceGroupsScreen),OriginCategoryBrowse=withScreenOrigin(CategoryBrowseScreen),OriginDetails=withScreenOrigin(DetailsScreen,true),OriginEpisodeLibrary=withScreenOrigin(EpisodeLibraryScreen),OriginPlayer=withScreenOrigin(PlayerScreen),OriginLibrary=withScreenOrigin(LibraryScreen),OriginSettings=withScreenOrigin(SettingsScreen),OriginHubSettings=withScreenOrigin(HubSettingsScreen),OriginReleases=withScreenOrigin(ReleasesScreen),OriginReleaseWeb=withScreenOrigin(ReleaseWebScreen),OriginAppLock=withScreenOrigin(AppLockScreen),OriginTmdbSettings=withScreenOrigin(TmdbSettingsScreen),OriginFilters=withScreenOrigin(FiltersScreen),OriginDownloads=withScreenOrigin(DownloadsScreen),OriginDownloadGroup=withScreenOrigin(DownloadGroupScreen),OriginDownloadSettings=withScreenOrigin(DownloadSettingsScreen),OriginTmdbCache=withScreenOrigin(TmdbCacheSettingsScreen);
/** 导航场景可绘制到顶部，播放器仍使用原有的安全区域。 */
function SafePlayerHost({children}:{children:React.ReactNode}){const {top}=useSafeAreaInsets();return <PlayerHost topInset={top} renderPlayer={(props,mini,host)=><PlayerView {...props} mini={mini} onMinimize={host.minimize} onRestore={host.restore} onCloseMini={host.close} onMiniDoubleTap={host.maximize} onVideoAspectRatio={host.setAspectRatio}/>} >{children}</PlayerHost>;}
/** 恢复下载任务并传递前后台生命周期；失败由下载页面展示。 */
function DownloadLifecycle(){useEffect(()=>{try{downloads.setBackgrounded(AppState.currentState!=='active');}catch(error){console.warn('下载服务初始化失败',error instanceof Error?error.message:String(error));}const sub=AppState.addEventListener('change',state=>{try{downloads.setBackgrounded(state!=='active');}catch(error){console.warn('下载生命周期更新失败',error instanceof Error?error.message:String(error));}});return()=>sub.remove();},[]);return null;}
/** 仅已安全绑定的 Hub 才会在启动时拉取；前后台事件不触发自动拉取。 */
function HubLifecycle(){useEffect(()=>{void dramaSettings?.refresh().catch(()=>{});const session=hubSession;if(!session)return;void session.start().catch(()=>{});const sub=AppState.addEventListener('change',state=>{if(state==='active')session.onResume();else session.onBackground();});return()=>{sub.remove();void session.shutdown().catch(()=>{});};},[]);return null;}
function ReleaseLifecycle(){useEffect(()=>{void releaseService.initialize();},[]);return null;}
/** HTYF 应用入口；使用 React Navigation 管理页面和返回行为。 */
export function App(){useState(()=>{try{sourceStore.ensureBuiltInSource();}catch{/* 仓库错误由首页及来源管理展示，不能覆盖损坏的数据。 */}});return <GestureHandlerRootView style={{flex:1}}><WindowOriginProvider><SafeAreaProvider><SafeAreaView edges={['left','right','bottom']} style={{flex:1}}><DownloadLifecycle/><HubLifecycle/><ReleaseLifecycle/><AppLockGate controller={appLockController} requiredWithoutBridge={appLockRequiredWithoutBridge}><AdultAccessProvider><SafePlayerHost><NavigationContainer><Stack.Navigator screenOptions={{headerShown:false}}><Stack.Screen name="Home" component={OriginHome}/><Stack.Screen name="Sources" component={OriginSources}/><Stack.Screen name="SourceEditor" component={OriginSourceEditor}/><Stack.Screen name="SourceImport" component={OriginSourceImport}/><Stack.Screen name="SourceGroups" component={OriginSourceGroups}/><Stack.Screen name="CategoryBrowse" component={OriginCategoryBrowse}/><Stack.Screen name="Details" component={OriginDetails}/><Stack.Screen name="EpisodeLibrary" component={OriginEpisodeLibrary}/><Stack.Screen name="Player" component={OriginPlayer}/><Stack.Screen name="Library" component={OriginLibrary}/><Stack.Screen name="Settings" component={OriginSettings}/><Stack.Screen name="Drama" component={OriginDrama}/><Stack.Screen name="DramaSettings" component={OriginDramaSettings}/><Stack.Screen name="DramaEpisodes" component={OriginDramaEpisodes}/><Stack.Screen name="DramaDetail" component={OriginDramaDetail}/><Stack.Screen name="HubSettings" component={OriginHubSettings}/><Stack.Screen name="Releases" component={OriginReleases}/><Stack.Screen name="ReleaseWeb" component={OriginReleaseWeb}/><Stack.Screen name="AppLock" component={OriginAppLock}/><Stack.Screen name="TmdbSettings" component={OriginTmdbSettings}/><Stack.Screen name="Filters" component={OriginFilters}/><Stack.Screen name="Downloads" component={OriginDownloads}/><Stack.Screen name="DownloadGroup" component={OriginDownloadGroup}/><Stack.Screen name="DownloadSettings" component={OriginDownloadSettings}/><Stack.Screen name="TmdbCache" component={OriginTmdbCache}/></Stack.Navigator></NavigationContainer></SafePlayerHost>{hubSession&&<PhoneSearchAssist/>}</AdultAccessProvider></AppLockGate></SafeAreaView></SafeAreaProvider></WindowOriginProvider></GestureHandlerRootView>;}
export default App;
