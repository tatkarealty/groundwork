// Entry: the global React that shared Groundwork code expects, then the app root.
import './src/shim';
import '@expo/metro-runtime';
import { renderRootComponent } from 'expo-router/build/renderRootComponent';
import { App } from './src/root';

renderRootComponent(App);
