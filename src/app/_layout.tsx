import React,{useEffect} from 'react';
import {Platform} from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaProvider,SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LibraryProvider } from '../provider';
export default function Layout(){useEffect(()=>{if(Platform.OS==='web'&&'serviceWorker'in navigator&&!__DEV__)void navigator.serviceWorker.register('/sw.js').catch(()=>{});},[]);return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:'#f6f8f7'}} edges={['top','bottom']}><LibraryProvider><StatusBar style="dark"/><Stack screenOptions={{headerShown:false,animation:'fade'}}/></LibraryProvider></SafeAreaView></SafeAreaProvider>;}
