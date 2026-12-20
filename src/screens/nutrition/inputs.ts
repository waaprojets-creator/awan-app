import React from 'react';
import { TextInput as RNTextInput, FlatList as RNFlatList } from 'react-native';

export const TextInput = RNTextInput as React.ComponentType<any>;
export const FlatList = RNFlatList as React.ComponentType<any>;
