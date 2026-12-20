import { FontSystemMono } from '../constants/typography';
import { Sp, Fs, Ls, Clr } from '../theme/tokens';
import React, { Component } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { logger } from '@/utils/logger';
import { perfMonitor } from '@/utils/perfMonitor';

interface Props { children: React.ReactNode; fallback?: React.ReactNode; }
interface State { error: Error | null; }

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    logger.error(error, { componentStack: info.componentStack ?? '' });
    perfMonitor.recordError(error.message);
  }

  override render() {
    if (this.state.error) {
      return this.props.fallback ?? (
        <View style={s.container}>
          <View style={s.box}>
            <Text style={s.label}>SYSTEM ERROR</Text>
            <Text style={s.message}>{this.state.error.message}</Text>
            <Text style={s.hint}>Relancer l'application</Text>
          </View>
        </View>
      );
    }
    return this.props.children;
  }
}

const s = StyleSheet.create({
  container: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    padding: Sp[6], backgroundColor: Clr.ink,
  },
  box: {
    backgroundColor: Clr.maroon, borderWidth: 1, borderColor: Clr.blood,
    padding: Sp[5], maxWidth: 360, width: '100%',
  },
  label: { color: Clr.red, fontFamily: FontSystemMono, fontSize: Fs.md, letterSpacing: Ls.md_02, marginBottom: Sp[2] },
  message: { color: Clr.paper, fontFamily: FontSystemMono, fontSize: Fs.t13 },
  hint: { color: Clr.paper40, fontFamily: FontSystemMono, fontSize: Fs.md, marginTop: Sp[2] },
});
