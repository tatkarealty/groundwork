// The app root: Groundwork's data lives above the router, so it survives navigation resets
// (signing in and out swaps whole sets of screens).
import React from 'react';
import { ExpoRoot } from 'expo-router';
import Head from 'expo-router/head';
// @ts-ignore: resolved by Expo's bundler
import { ctx } from 'expo-router/_ctx';
import 'expo-router/build/fast-refresh';
import { DataProvider } from './lib/data';

export function App() {
  return (
    <Head.Provider>
      <DataProvider>
        <ExpoRoot context={ctx} />
      </DataProvider>
    </Head.Provider>
  );
}
