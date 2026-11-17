import { BorderRadius, Colors, Fonts, Spacing } from "@/constants/theme";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ScrollView,
} from "react-native";
import { Modal } from "@/components/FramedModal";

export type NotificationTime = {
  hour: number;
  minute: number;
};

type NotificationTimeEditorProps = {
  times: NotificationTime[];
  onTimesChange: (times: NotificationTime[]) => void;
  enabled: boolean;
};

function timesEqual(a: NotificationTime, b: NotificationTime): boolean {
  return a.hour === b.hour && a.minute === b.minute;
}

function TimeDisplay({ hour, minute }: NotificationTime) {
  const displayHour = hour % 12 || 12;
  const ampm = hour < 12 ? "AM" : "PM";
  return `${displayHour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")} ${ampm}`;
}

function TimePickerModal({
  visible,
  time,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  time: NotificationTime;
  onConfirm: (time: NotificationTime) => void;
  onCancel: () => void;
}) {
  const [hour, setHour] = useState(time.hour);
  const [minute, setMinute] = useState(time.minute);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Set Time</Text>

          <View style={styles.timePickerRow}>
            <View style={styles.timeColumn}>
              <Text style={styles.timeLabel}>Hour</Text>
              <ScrollView
                style={styles.timeScroll}
                showsVerticalScrollIndicator={false}
              >
                {Array.from({ length: 24 }, (_, i) => (
                  <TouchableOpacity
                    key={i}
                    onPress={() => setHour(i)}
                    style={[
                      styles.timeOption,
                      hour === i && styles.timeOptionSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timeOptionText,
                        hour === i && styles.timeOptionTextSelected,
                      ]}
                    >
                      {i.toString().padStart(2, "0")}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.timeColumn}>
              <Text style={styles.timeLabel}>Minute</Text>
              <ScrollView
                style={styles.timeScroll}
                showsVerticalScrollIndicator={false}
              >
                {[0, 15, 30, 45].map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setMinute(m)}
                    style={[
                      styles.timeOption,
                      minute === m && styles.timeOptionSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timeOptionText,
                        minute === m && styles.timeOptionTextSelected,
                      ]}
                    >
                      {m.toString().padStart(2, "0")}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </View>

          <View style={styles.modalButtons}>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={onCancel}
            >
              <Text style={styles.modalButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, styles.modalButtonPrimary]}
              onPress={() => onConfirm({ hour, minute })}
            >
              <Text style={styles.modalButtonTextPrimary}>Confirm</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function NotificationTimeEditor({
  times,
  onTimesChange,
  enabled,
}: NotificationTimeEditorProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingTime, setEditingTime] = useState<NotificationTime | null>(null);

  const handleEditTime = (index: number) => {
    setEditingIndex(index);
    setEditingTime(times[index]);
  };

  const handleConfirmTime = (time: NotificationTime) => {
    if (editingIndex !== null) {
      const isDuplicate = times.some(
        (t, i) => i !== editingIndex && timesEqual(t, time),
      );
      if (isDuplicate) {
        Alert.alert("Duplicate time", "You already have a reminder set for that time.");
        return;
      }
      const newTimes = [...times];
      newTimes[editingIndex] = time;
      onTimesChange(newTimes);
      setEditingIndex(null);
      setEditingTime(null);
    }
  };

  const handleAddTime = () => {
    let candidate = { hour: 10, minute: 0 };
    let hour = candidate.hour;
    while (times.some((t) => timesEqual(t, candidate)) && hour < 24) {
      hour += 1;
      candidate = { hour, minute: 0 };
    }
    if (times.some((t) => timesEqual(t, candidate))) {
      Alert.alert("Can't add more", "You've already got a reminder at every available time.");
      return;
    }
    onTimesChange([...times, candidate]);
  };

  const handleRemoveTime = (index: number) => {
    if (times.length > 1) {
      onTimesChange(times.filter((_, i) => i !== index));
    }
  };

  return (
    <View>
      <View style={styles.container}>
        <Text style={styles.title}>Daily Scan Reminder Times</Text>
        <Text style={styles.subtitle}>
          {enabled
            ? "Customize when you want to be reminded to scan"
            : "Enable daily scan reminders to customize times"}
        </Text>

        {enabled && (
          <View style={styles.timesList}>
            {times.map((time, index) => (
              <View key={index} style={styles.timeItem}>
                <TouchableOpacity
                  onPress={() => handleEditTime(index)}
                  style={styles.timeItemContent}
                >
                  <View style={styles.timeItemIcon}>
                    <Ionicons
                      name="time-outline"
                      size={rp(16)}
                      color={Colors.primary}
                    />
                  </View>
                  <Text style={styles.timeItemText}>
                    {TimeDisplay(time)}
                  </Text>
                </TouchableOpacity>
                {times.length > 1 && (
                  <TouchableOpacity
                    onPress={() => handleRemoveTime(index)}
                    style={styles.removeButton}
                  >
                    <Ionicons
                      name="close-circle"
                      size={rp(20)}
                      color={Colors.error}
                    />
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}

        {enabled && (
          <TouchableOpacity
            style={styles.addButton}
            onPress={handleAddTime}
          >
            <Ionicons name="add-circle-outline" size={rp(20)} color={Colors.primary} />
            <Text style={styles.addButtonText}>Add Another Time</Text>
          </TouchableOpacity>
        )}
      </View>

      {editingTime !== null && (
        <TimePickerModal
          visible={editingIndex !== null}
          time={editingTime}
          onConfirm={handleConfirmTime}
          onCancel={() => {
            setEditingIndex(null);
            setEditingTime(null);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.lg,
    paddingHorizontal: Spacing.xl,
  },
  title: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(16),
    fontWeight: "600",
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    fontFamily: Fonts.body,
    fontSize: rf(13),
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  timesList: {
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  timeItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  timeItemContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  timeItemIcon: {
    width: rs(24),
    height: rs(24),
    borderRadius: rs(12),
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  timeItemText: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.text,
  },
  removeButton: {
    padding: Spacing.xs,
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  addButtonText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(14),
    color: Colors.primary,
    fontWeight: "500",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    width: "85%",
    maxWidth: rp(300),
  },
  modalTitle: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(18),
    color: Colors.text,
    marginBottom: Spacing.lg,
    textAlign: "center",
  },
  timePickerRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  timeColumn: {
    flex: 1,
  },
  timeLabel: {
    fontFamily: Fonts.body,
    fontSize: rf(12),
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  timeScroll: {
    height: rp(150),
  },
  timeOption: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xs,
  },
  timeOptionSelected: {
    backgroundColor: Colors.primary,
  },
  timeOptionText: {
    fontFamily: Fonts.body,
    fontSize: rf(16),
    color: Colors.text,
    textAlign: "center",
  },
  timeOptionTextSelected: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  modalButtons: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  modalButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
  },
  modalButtonPrimary: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  modalButtonText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(14),
    color: Colors.primary,
    fontWeight: "500",
  },
  modalButtonTextPrimary: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(14),
    color: "#FFFFFF",
    fontWeight: "500",
  },
});
