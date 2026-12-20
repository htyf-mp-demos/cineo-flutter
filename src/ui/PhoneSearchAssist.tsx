import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hubSession } from '../platform/hub';
import { HubApiError, type InputSession } from '../core/hubApi';
import { CapsuleAware } from './CapsuleAware';
import { CircularLoadingIndicator } from './CircularLoadingIndicator';

function Action({
  label,
  onPress,
  disabled = false,
  filled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  filled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.action,
        filled && styles.primary,
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text style={{ color: filled ? 'black' : '#FFA13A' }}>{label}</Text>
    </Pressable>
  );
}

/** Mounted inside the unlocked tree. Manual checks never create sessions on the TV. */
export function PhoneSearchAssist({ onClose }: { onClose?: () => void }) {
  const manual = !!onClose,
    top = useSafeAreaInsets().top;
  const [available, setAvailable] = useState<InputSession[]>([]),
    [sessions, setSessions] = useState<InputSession[]>([]);
  const [loading, setLoading] = useState(manual),
    [message, setMessage] = useState(''),
    [selected, select] = useState(''),
    [text, setText] = useState('');
  const [sending, setSending] = useState(false),
    [attempted, setAttempted] = useState(false),
    [error, setError] = useState('');
  const revision = useRef(0),
    busy = useRef(false),
    submitted = useRef(false),
    dismiss = useRef(onClose);
  dismiss.current = onClose;
  const open = (list: InputSession[]) => {
    setSessions(list);
    select(list.length === 1 ? list[0].id : '');
    setText('');
    setError('');
    setAttempted(false);
    submitted.current = false;
  };
  const poll = async () => {
    if (
      (submitted.current && !manual) ||
      busy.current ||
      AppState.currentState === 'background' ||
      AppState.currentState === 'inactive'
    )
      return;
    const id = ++revision.current;
    busy.current = true;
    if (manual) {
      setLoading(true);
      setMessage('');
    }
    try {
      const list = await hubSession?.inputSessions?.();
      if (id !== revision.current) return;
      if (!manual) setAvailable(list ?? []);
      else if (!hubSession)
        setMessage(
          '宿主尚未提供隔离的系统安全存储，暂时无法绑定 Cineo Hub 或协助电视输入。',
        );
      else if (!list)
        setMessage('手机尚未绑定 Cineo Hub，请先在云端同步中绑定。');
      else if (!list.length)
        setMessage(
          '当前没有可用的电视输入会话。请确认电视与手机绑定同一账号，并在电视上聚焦搜索框后重试。',
        );
      else open(list);
    } catch (e) {
      if (id !== revision.current) return;
      if (manual)
        setMessage(
          e instanceof HubApiError
            ? '检查失败：' + e.message + '。请检查绑定或网络后重试。'
            : '检查失败，请检查网络后重试。',
        );
      else setAvailable([]);
    } finally {
      if (id === revision.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  };
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      clearInterval(timer);
      revision.current++;
      busy.current = false;
    };
    const start = () => {
      stop();
      void poll();
      if (!manual && hubSession) timer = setInterval(() => void poll(), 3000);
    };
    start();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') start();
      else {
        stop();
        submitted.current = false;
        setAvailable([]);
        setSessions([]);
        setSending(false);
        dismiss.current?.();
      }
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [manual]);
  const finish = (sent = false) => {
    if (!sessions.length) {
      onClose?.();
      return;
    }
    setSessions([]);
    setSending(false);
    if (manual)
      setMessage(
        sent
          ? '已发送到电视，请在电视上确认搜索。'
          : '输入已取消，可重新检查电视输入会话。',
      );
    else {
      submitted.current = false;
      setAvailable([]);
      void poll();
    }
  };
  const submit = async () => {
    if (submitted.current) return;
    const value = text.trim();
    if (!selected || !value || Array.from(value).length > 500) {
      setError('请选择电视并输入 1–500 个字符');
      return;
    }
    submitted.current = true;
    setSending(true);
    setAttempted(true);
    setError('');
    const id = revision.current;
    try {
      if (!hubSession) throw Error();
      await hubSession.submitInput(selected, value);
      if (id === revision.current) finish(true);
    } catch {
      if (id === revision.current)
        setError('发送失败，会话可能已失效或已由其他手机提交，请关闭后重试');
    } finally {
      if (id === revision.current) setSending(false);
    }
  };
  useEffect(() => {
    if (!manual && !sessions.length) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!sending) finish();
      return true;
    });
    return () => sub.remove();
  }, [sessions, sending, manual]);
  if (!manual && !sessions.length)
    return available.length ? (
      <View style={{ position: 'absolute', top: top + 8, right: 12 }}>
        <CapsuleAware>
          <Action
            label={'⌨  电视需要输入（' + available.length + '）'}
            onPress={() => open(available)}
          />
        </CapsuleAware>
      </View>
    ) : null;
  return (
    <KeyboardAvoidingView
      accessibilityViewIsModal
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.overlay}
    >
      <Pressable
        accessibilityLabel="关闭电视协助"
        disabled={sending}
        onPress={() => finish()}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.card}>
        <Text style={styles.title}>
          {sessions.length ? '协助电视搜索' : '电视协助输入'}
        </Text>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
          {sessions.length ? (
            <>
              {sessions.map(tv => (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected === tv.id }}
                  key={tv.id}
                  disabled={sending}
                  onPress={() => select(tv.id)}
                  style={styles.row}
                >
                  <Text style={styles.text}>
                    {selected === tv.id ? '◉' : '○'}　{tv.tv_name || '电视'}
                  </Text>
                  <Text style={styles.sub}>
                    有效期至{' '}
                    {new Date(tv.expires_at).toLocaleTimeString(undefined, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </Pressable>
              ))}
              <TextInput
                autoFocus
                editable={!sending}
                value={text}
                onChangeText={setText}
                accessibilityLabel="搜索内容"
                placeholder="搜索内容"
                placeholderTextColor="#aaa"
                style={styles.input}
              />
              {!!error && (
                <Text accessibilityRole="alert" style={{ color: '#ffaaaa' }}>
                  {error}
                </Text>
              )}
            </>
          ) : loading ? (
            <View style={styles.actions}>
              <CircularLoadingIndicator />
              <Text style={styles.text}>正在检查电视输入会话…</Text>
            </View>
          ) : (
            <Text style={styles.text}>{message}</Text>
          )}
        </ScrollView>
        <View style={styles.actions}>
          <Action
            label={sessions.length ? '取消' : '关闭'}
            disabled={sending}
            onPress={() => finish()}
          />
          {!loading && (
            <Action
              filled
              label={sessions.length ? '发送到电视' : '重新检查'}
              disabled={attempted && !!sessions.length}
              onPress={sessions.length ? submit : poll}
            />
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0009',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  card: {
    backgroundColor: '#252525',
    borderRadius: 24,
    padding: 24,
    width: '85%',
    maxWidth: 480,
    maxHeight: '85%',
    gap: 18,
  },
  title: { color: 'white', fontSize: 22 },
  text: { color: '#fff', fontSize: 15 },
  sub: { color: '#bbb', paddingLeft: 30 },
  row: { paddingVertical: 10, gap: 5 },
  input: {
    color: 'white',
    fontSize: 16,
    borderBottomWidth: 1,
    borderColor: '#FFA13A',
    minHeight: 48,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  action: {
    backgroundColor: '#252525',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 15,
    borderRadius: 24,
  },
  primary: { backgroundColor: '#FFA13A' },
});
