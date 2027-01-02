import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { InstalledApp } from '../services/nativeBlocker';

interface AppPickerModalProps {
  visible: boolean;
  apps: InstalledApp[];
  onSelect: (app: InstalledApp) => void;
  onClose: () => void;
}

export const AppPickerModal: React.FC<AppPickerModalProps> = ({
  visible,
  apps,
  onSelect,
  onClose,
}) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.packageName.toLowerCase().includes(q)
    );
  }, [apps, search]);

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Escolher Aplicativo para Bloquear</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeBtn}>Fechar</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.search}
            placeholder="Buscar app (ex: Instagram, YouTube, TikTok)..."
            placeholderTextColor="#64748b"
            value={search}
            onChangeText={setSearch}
          />

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.packageName}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.row}
                onPress={() => onSelect(item)}
              >
                <Text style={styles.appName}>{item.name}</Text>
                <Text style={styles.pkgName}>{item.packageName}</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              <Text style={styles.empty}>
                Nenhum app encontrado. (Disponível apenas no APK instalado.)
              </Text>
            }
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#131a27',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    maxHeight: '82%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    color: '#f1f5f9',
    fontSize: 16,
    fontWeight: '700',
  },
  closeBtn: {
    color: '#818cf8',
    fontWeight: '600',
  },
  search: {
    backgroundColor: '#172030',
    borderColor: '#263248',
    borderWidth: 1,
    borderRadius: 10,
    color: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  row: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#263248',
  },
  appName: {
    color: '#f1f5f9',
    fontSize: 15,
    fontWeight: '600',
  },
  pkgName: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
  },
  empty: {
    color: '#94a3b8',
    textAlign: 'center',
    paddingVertical: 24,
  },
});
