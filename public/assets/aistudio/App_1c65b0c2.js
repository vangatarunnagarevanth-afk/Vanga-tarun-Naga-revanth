import React, { useEffect, useMemo, useState } from "react";
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StatusBar, StyleSheet, Switch, Text, TextInput, View
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import * as Notifications from "expo-notifications";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

const STORE = "medicare-ai-v1";
const C = {
  bg: "#080D1B", panel: "#111A2E", panel2: "#17233B", line: "#263653",
  text: "#F3F7FF", muted: "#9BAAC4", mint: "#72E6D1", blue: "#6C8CFF",
  purple: "#B28CFF", pink: "#FF83B7", orange: "#FFBE72", red: "#FF7185"
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false
  })
});

const pad = n => String(n).padStart(2, "0");
const timeLabel = t => {
  if (!t) return "—";
  const [h, m] = t.split(":").map(Number);
  return `${pad((h % 12) || 12)}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`;
};
const today = () => new Date().toISOString().slice(0, 10);
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function Btn({ title, onPress, kind = "primary", small = false }) {
  return <Pressable onPress={onPress} style={[styles.btn, kind === "ghost" && styles.ghostBtn, kind === "danger" && styles.dangerBtn, small && styles.smallBtn]}>
    <Text style={[styles.btnText, kind !== "primary" && styles.ghostText]}>{title}</Text>
  </Pressable>;
}
function Field({ label, value, onChangeText, placeholder, keyboardType }) {
  return <View style={{ marginBottom: 12 }}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder}
      placeholderTextColor="#667692" keyboardType={keyboardType || "default"}
      style={styles.input} />
  </View>;
}
function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}
function Header({ eyebrow, title, subtitle }) {
  return <View style={{ marginBottom: 20 }}>
    <Text style={styles.eyebrow}>{eyebrow}</Text>
    <Text style={styles.heading}>{title}</Text>
    {!!subtitle && <Text style={styles.subheading}>{subtitle}</Text>}
  </View>;
}

function AppContent() {
  const [tab, setTab] = useState("Home");
  const [profile, setProfile] = useState({ name: "", phone: "", email: "", emergency: "" });
  const [meds, setMeds] = useState([]);
  const [history, setHistory] = useState([]);
  const [notes, setNotes] = useState([]);
  const [chat, setChat] = useState([{ id: uid(), role: "assistant", text: "Hi! I’m your MediCare AI companion. I can help organize your routine and explain general medicine information. I can’t diagnose or change prescribed doses." }]);
  const [draft, setDraft] = useState("");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", dose: "", instructions: "After food", time: "08:00", stock: "30" });
  const [noteText, setNoteText] = useState("");
  const [profileEditing, setProfileEditing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [remindersEnabled, setRemindersEnabled] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORE);
        if (raw) {
          const d = JSON.parse(raw);
          setProfile(d.profile || profile); setMeds(d.meds || []);
          setHistory(d.history || []); setNotes(d.notes || []);
          setChat(d.chat?.length ? d.chat : chat);
        }
      } catch (e) { console.warn("Could not load saved data", e); }
      setLoaded(true);
    })();
    Notifications.setNotificationChannelAsync("medicine-reminders", {
      name: "Medicine reminders", importance: Notifications.AndroidImportance.MAX,
      sound: "default", vibrationPattern: [0, 250, 250, 250]
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORE, JSON.stringify({ profile, meds, history, notes, chat }))
      .catch(e => console.warn("Save failed", e));
  }, [profile, meds, history, notes, chat, loaded]);

  const todayHistory = history.filter(h => h.date === today());
  const takenToday = todayHistory.filter(h => h.status === "Taken").length;
  const upcoming = useMemo(() => [...meds].sort((a,b) => a.time.localeCompare(b.time)), [meds]);

  async function askPermission() {
    const p = await Notifications.requestPermissionsAsync();
    if (!p.granted) {
      Alert.alert("Notifications are off", "Enable notifications in your phone settings to receive medicine reminders.");
      return false;
    }
    return true;
  }
  async function scheduleReminder(med) {
    if (!remindersEnabled) return null;
    const ok = await askPermission();
    if (!ok) return null;
    const [hour, minute] = med.time.split(":").map(Number);
    try {
      return await Notifications.scheduleNotificationAsync({
        content: {
          title: `Medicine time: ${med.name}`,
          body: `${med.dose || "Your prescribed dose"} • ${med.instructions}. Open MediCare AI to record this dose.`,
          sound: "default",
          data: { medicineId: med.id }
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: "medicine-reminders" }
      });
    } catch (e) {
      Alert.alert("Reminder could not be scheduled", "Check notification permissions and try again.");
      return null;
    }
  }
  async function cancelReminder(id) {
    if (id) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  }
  function openAdd() {
    setEditing(null); setForm({ name: "", dose: "", instructions: "After food", time: "08:00", stock: "30" }); setModal(true);
  }
  function openEdit(m) {
    setEditing(m); setForm({ name: m.name, dose: m.dose, instructions: m.instructions, time: m.time, stock: String(m.stock ?? "") }); setModal(true);
  }
  async function saveMedicine() {
    if (!form.name.trim() || !form.time.match(/^(?:[01]\d|2[0-3]):[0-5]\d$/)) {
      Alert.alert("Check medicine details", "Enter a medicine name and a valid 24-hour time (for example, 08:30)."); return;
    }
    const base = { ...form, name: form.name.trim(), id: editing?.id || uid(), stock: Number(form.stock) || 0, notificationId: null };
    if (editing) await cancelReminder(editing.notificationId);
    const notificationId = await scheduleReminder(base);
    const saved = { ...base, notificationId };
    setMeds(old => editing ? old.map(m => m.id === editing.id ? saved : m) : [...old, saved]);
    setModal(false);
  }
  async function deleteMedicine(m) {
    Alert.alert("Delete medicine?", `Remove ${m.name} and its reminder?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        await cancelReminder(m.notificationId); setMeds(old => old.filter(x => x.id !== m.id));
      }}
    ]);
  }
  function recordDose(m, status) {
    const existing = history.find(h => h.medicineId === m.id && h.date === today() && h.time === m.time);
    if (existing) {
      setHistory(old => old.map(h => h.id === existing.id ? { ...h, status, recordedAt: new Date().toISOString() } : h));
    } else {
      setHistory(old => [{ id: uid(), medicineId: m.id, name: m.name, dose: m.dose, date: today(), time: m.time, status, recordedAt: new Date().toISOString() }, ...old]);
    }
  }
  function addNote() {
    if (!noteText.trim()) return;
    setNotes(old => [{ id: uid(), text: noteText.trim(), createdAt: new Date().toISOString() }, ...old]);
    setNoteText("");
  }
  function aiReply(q) {
    const s = q.toLowerCase();
    if (s.includes("miss") || s.includes("forgot")) return "If you missed a dose, check the patient leaflet or ask your pharmacist/prescriber for medicine-specific advice. Do not double a dose unless your clinician specifically instructed you to.";
    if (s.includes("side effect") || s.includes("reaction")) return "Side effects depend on the medicine and your health history. Check its official patient leaflet and contact your pharmacist or doctor. Seek urgent medical help for trouble breathing, facial/throat swelling, or a severe reaction.";
    if (s.includes("schedule") || s.includes("remind")) return "Open Medicines → Add medicine, enter the prescribed dose and a 24-hour reminder time (such as 08:00). Allow notifications when prompted. You can edit the time any time.";
    if (s.includes("dose") || s.includes("how much")) return "Follow the dose written by your prescriber or pharmacist. I can help you organize the schedule, but I must not recommend starting, stopping, or changing a dose.";
    return "I can help with reminder setup, medicine schedule organization, and general health education. For advice specific to a medicine, tell me its exact name and strength, and verify the answer with your pharmacist or doctor.";
  }
  function sendChat() {
    const q = draft.trim(); if (!q) return;
    setChat(old => [...old, { id: uid(), role: "user", text: q }, { id: uid(), role: "assistant", text: aiReply(q) }]);
    setDraft("");
  }

  const tabs = [{ id: "Home", icon: "⌂" }, { id: "Medicines", icon: "✚" }, { id: "History", icon: "▤" }, { id: "AI", icon: "✧" }, { id: "Profile", icon: "◎" }];
  const greeting = profile.name ? `Hello, ${profile.name.split(" ")[0]}` : "Hello there";

  return <SafeAreaView style={styles.safe}>
    <StatusBar barStyle="light-content" />
    <LinearGradient colors={["#101A34", C.bg, "#090E1D"]} style={styles.background}>
      <View style={styles.topbar}>
        <View style={styles.brandMark}><Text style={{ color: C.mint, fontSize: 20, fontWeight: "900" }}>✦</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.brand}>MEDICARE <Text style={{ color: C.mint }}>AI</Text></Text>
          <Text style={styles.brandSub}>PERSONAL HEALTH COMPANION</Text>
        </View>
        <View style={styles.livePill}><View style={styles.dot} /><Text style={styles.liveText}>READY</Text></View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {tab === "Home" && <>
          <Header eyebrow="YOUR WELLNESS SPACE" title={greeting} subtitle="A little consistency goes a long way." />
          <LinearGradient colors={["#243C68", "#20264F", "#29224D"]} style={styles.hero}>
            <View style={styles.heroOrb} />
            <Text style={styles.heroLabel}>TODAY'S MEDICINE PROGRESS</Text>
            <View style={styles.progressRow}>
              <Text style={styles.progressNumber}>{takenToday}<Text style={styles.progressTotal}> / {meds.length}</Text></Text>
              <Text style={styles.progressCaption}>recorded as taken</Text>
            </View>
            <View style={styles.track}><View style={[styles.fill, { width: `${meds.length ? Math.min(100, takenToday / meds.length * 100) : 0}%` }]} /></View>
            <Text style={styles.heroFoot}>{meds.length ? `${Math.round(takenToday / meds.length * 100)}% of today's listed medicines recorded` : "Add your first medicine to begin tracking"}</Text>
          </LinearGradient>
          <View style={styles.sectionRow}><Text style={styles.sectionTitle}>Today's schedule</Text><Pressable onPress={() => setTab("Medicines")}><Text style={styles.link}>Manage all →</Text></Pressable></View>
          {upcoming.length === 0 ? <Card><Text style={styles.emptyTitle}>Your schedule starts here</Text><Text style={styles.muted}>Add a medicine and choose the time prescribed by your clinician.</Text><Btn title="+ Add medicine" onPress={openAdd} /></Card> :
            upcoming.map(m => <MedicineCard key={m.id} med={m} onTaken={() => recordDose(m, "Taken")} onSkip={() => recordDose(m, "Skipped")} onEdit={() => openEdit(m)} onDelete={() => deleteMedicine(m)} compact />)}
          <View style={styles.sectionRow}><Text style={styles.sectionTitle}>Quick actions</Text></View>
          <View style={styles.quickGrid}>
            <Quick title="Add medicine" sub="Set a reminder" icon="＋" color={C.mint} onPress={openAdd} />
            <Quick title="Ask AI" sub="Get general guidance" icon="✧" color={C.purple} onPress={() => setTab("AI")} />
            <Quick title="Dose history" sub="Review your log" icon="▤" color={C.blue} onPress={() => setTab("History")} />
            <Quick title="Health notes" sub="Save an update" icon="✎" color={C.pink} onPress={() => setTab("Profile")} />
          </View>
        </>}

        {tab === "Medicines" && <>
          <Header eyebrow="YOUR PERSONAL PLAN" title="Medicines" subtitle="Manage your routine and daily reminders." />
          <Btn title="+ Add a medicine" onPress={openAdd} />
          <View style={{ height: 14 }} />
          {meds.length === 0 ? <Card><Text style={styles.emptyTitle}>No medicines added yet</Text><Text style={styles.muted}>Add medicine name, prescribed dose, instructions and reminder time.</Text></Card> :
            meds.map(m => <MedicineCard key={m.id} med={m} onTaken={() => recordDose(m, "Taken")} onSkip={() => recordDose(m, "Skipped")} onEdit={() => openEdit(m)} onDelete={() => deleteMedicine(m)} />)}
          <Card style={{ marginTop: 8 }}>
            <Text style={styles.cardTitle}>Reminder notifications</Text>
            <View style={styles.switchRow}><Text style={styles.muted}>Enable scheduled alerts</Text><Switch value={remindersEnabled} onValueChange={async v => {
              setRemindersEnabled(v);
              if (!v) await Notifications.cancelAllScheduledNotificationsAsync();
              else for (const m of meds) { await cancelReminder(m.notificationId); const id = await scheduleReminder(m); setMeds(old => old.map(x => x.id === m.id ? { ...x, notificationId: id } : x)); }
            }} trackColor={{ false: "#35435C", true: "#277E78" }} thumbColor={remindersEnabled ? C.mint : "#9BAAC4"} /></View>
            <Text style={styles.tiny}>Alerts use your device's local notification system. Check phone settings and battery restrictions if alerts are delayed.</Text>
          </Card>
        </>}

        {tab === "History" && <>
          <Header eyebrow="YOUR CONSISTENCY, VISUALIZED" title="Dose history" subtitle="A record of doses you mark in the app." />
          <View style={styles.statsRow}>
            <Stat value={String(takenToday)} label="TAKEN TODAY" color={C.mint} />
            <Stat value={String(todayHistory.filter(h => h.status === "Skipped").length)} label="SKIPPED TODAY" color={C.orange} />
            <Stat value={String(history.length)} label="TOTAL RECORDS" color={C.blue} />
          </View>
          <Text style={styles.sectionTitle}>Recent activity</Text>
          {history.length === 0 ? <Card><Text style={styles.emptyTitle}>No history yet</Text><Text style={styles.muted}>Use Taken or Skipped on a medicine card to create a record.</Text></Card> :
            history.slice().sort((a,b) => b.recordedAt.localeCompare(a.recordedAt)).map(h => <Card key={h.id} style={styles.historyCard}>
              <View style={styles.historyIcon}><Text style={{ color: C.mint }}>✚</Text></View>
              <View style={{ flex: 1 }}><Text style={styles.cardTitle}>{h.name}</Text><Text style={styles.tiny}>{h.date} · {timeLabel(h.time)} · {h.dose || "Dose not specified"}</Text></View>
              <Text style={[styles.status, { color: h.status === "Taken" ? C.mint : C.orange }]}>{h.status}</Text>
            </Card>)}
          <Btn title="Export history (coming soon)" kind="ghost" onPress={() => Alert.alert("Export", "PDF/CSV export can be added in the next release.")} />
        </>}

        {tab === "AI" && <>
          <Header eyebrow="INTELLIGENCE WITH CARE" title="AI assistant" subtitle="General guidance for organizing your health routine." />
          <LinearGradient colors={["#2C285A", "#18294A"]} style={styles.aiBanner}>
            <Text style={{ fontSize: 26, color: C.purple }}>✧</Text>
            <View style={{ flex: 1 }}><Text style={styles.cardTitle}>MediCare companion</Text><Text style={styles.tiny}>Helpful information · Not a medical professional</Text></View>
          </LinearGradient>
          <View style={styles.chatBox}>
            {chat.map(m => <View key={m.id} style={[styles.bubble, m.role === "user" ? styles.userBubble : styles.aiBubble]}>
              <Text style={styles.bubbleLabel}>{m.role === "user" ? "YOU" : "MEDICARE AI"}</Text><Text style={styles.bubbleText}>{m.text}</Text>
            </View>)}
          </View>
          <View style={styles.chatInputRow}>
            <TextInput value={draft} onChangeText={setDraft} placeholder="Ask about reminders or medicine info…" placeholderTextColor="#74829B" style={[styles.input, { flex: 1, marginBottom: 0 }]} multiline />
            <Pressable style={styles.sendBtn} onPress={sendChat}><Text style={{ color: C.bg, fontSize: 20, fontWeight: "900" }}>↑</Text></Pressable>
          </View>
          <Text style={styles.tiny}>This starter uses a local demo response engine, not a connected medical AI service. Verify medicine advice with a pharmacist or clinician.</Text>
        </>}

        {tab === "Profile" && <>
          <Header eyebrow="YOUR SPACE" title="Personal profile" subtitle="Keep your contact details and personal notes together." />
          <Card>
            <View style={styles.avatar}><Text style={{ color: C.mint, fontSize: 28, fontWeight: "800" }}>{profile.name ? profile.name[0].toUpperCase() : "U"}</Text></View>
            <Text style={[styles.cardTitle, { textAlign: "center", fontSize: 18 }]}>{profile.name || "Your name"}</Text>
            <Text style={[styles.tiny, { textAlign: "center" }]}>{profile.phone || "Add your mobile number"}</Text>
            <Btn title={profileEditing ? "Save profile" : "Edit profile"} onPress={() => setProfileEditing(v => !v)} />
            {profileEditing && <>
              <Field label="FULL NAME" value={profile.name} onChangeText={v => setProfile(p => ({ ...p, name: v }))} placeholder="Your name" />
              <Field label="MOBILE NUMBER" value={profile.phone} onChangeText={v => setProfile(p => ({ ...p, phone: v }))} placeholder="+91 00000 00000" keyboardType="phone-pad" />
              <Field label="EMAIL" value={profile.email} onChangeText={v => setProfile(p => ({ ...p, email: v }))} placeholder="you@example.com" keyboardType="email-address" />
              <Field label="EMERGENCY CONTACT" value={profile.emergency} onChangeText={v => setProfile(p => ({ ...p, emergency: v }))} placeholder="Name and phone number" />
              <Btn title="Done" onPress={() => setProfileEditing(false)} kind="ghost" />
            </>}
          </Card>
          <Text style={styles.sectionTitle}>Personal notepad</Text>
          <Card>
            <TextInput value={noteText} onChangeText={setNoteText} placeholder="Write a health note, doctor instruction or appointment detail…" placeholderTextColor="#74829B" multiline style={[styles.input, { minHeight: 88, textAlignVertical: "top" }]} />
            <Btn title="Save note" onPress={addNote} />
          </Card>
          {notes.map(n => <Card key={n.id}>
            <Text style={styles.tiny}>{new Date(n.createdAt).toLocaleString()}</Text>
            <Text style={styles.bubbleText}>{n.text}</Text>
            <Pressable onPress={() => setNotes(old => old.filter(x => x.id !== n.id))}><Text style={[styles.link, { color: C.red, marginTop: 8 }]}>Delete note</Text></Pressable>
          </Card>)}
          <Card><Text style={styles.cardTitle}>Account & privacy</Text><Text style={styles.tiny}>This prototype stores profile, medicines, notes and history locally on this device. It does not provide cloud sync, verified OTP login, encrypted health-data backup or multi-device access yet.</Text></Card>
        </>}
      </ScrollView>

      <View style={styles.nav}>
        {tabs.map(t => <Pressable key={t.id} onPress={() => setTab(t.id)} style={styles.navItem}>
          <Text style={[styles.navIcon, { color: tab === t.id ? C.mint : C.muted }]}>{t.icon}</Text>
          <Text style={[styles.navLabel, { color: tab === t.id ? C.mint : C.muted }]}>{t.id}</Text>
          {tab === t.id && <View style={styles.navActive} />}
        </Pressable>)}
      </View>

      <Modal visible={modal} animationType="slide" transparent onRequestClose={() => setModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalShade}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.heading}>{editing ? "Edit medicine" : "Add medicine"}</Text>
            <Text style={styles.subheading}>Use the instructions on your prescription.</Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Field label="MEDICINE NAME" value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} placeholder="e.g. Medicine name" />
              <Field label="PRESCRIBED DOSE" value={form.dose} onChangeText={v => setForm(f => ({ ...f, dose: v }))} placeholder="e.g. 1 tablet (as prescribed)" />
              <Field label="REMINDER TIME (24-HOUR)" value={form.time} onChangeText={v => setForm(f => ({ ...f, time: v }))} placeholder="08:00" />
              <Field label="INSTRUCTIONS" value={form.instructions} onChangeText={v => setForm(f => ({ ...f, instructions: v }))} placeholder="After food / Before food" />
              <Field label="STOCK COUNT (OPTIONAL)" value={form.stock} onChangeText={v => setForm(f => ({ ...f, stock: v }))} placeholder="30" keyboardType="number-pad" />
              <Btn title={editing ? "Save changes" : "Save medicine & reminder"} onPress={saveMedicine} />
              <Btn title="Cancel" kind="ghost" onPress={() => setModal(false)} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </LinearGradient>
  </SafeAreaView>;
}

function MedicineCard({ med, onTaken, onSkip, onEdit, onDelete, compact }) {
  return <Card style={{ marginBottom: 10 }}>
    <View style={styles.medRow}>
      <View style={styles.medIcon}><Text style={{ color: C.mint, fontSize: 20 }}>✚</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.cardTitle}>{med.name}</Text>
        <Text style={styles.tiny}>{med.dose || "Dose not specified"} · {med.instructions}</Text>
      </View>
      <Text style={styles.medTime}>{timeLabel(med.time)}</Text>
    </View>
    <View style={styles.cardDivider} />
    <View style={styles.actionRow}>
      <Pressable onPress={onTaken} style={styles.takenBtn}><Text style={styles.takenText}>✓ Taken</Text></Pressable>
      <Pressable onPress={onSkip} style={styles.skipBtn}><Text style={styles.skipText}>Skip</Text></Pressable>
      {!compact && <><Pressable onPress={onEdit} style={styles.textAction}><Text style={styles.link}>Edit</Text></Pressable><Pressable onPress={onDelete} style={styles.textAction}><Text style={[styles.link, { color: C.red }]}>Delete</Text></Pressable></>}
    </View>
  </Card>;
}
function Quick({ title, sub, icon, color, onPress }) {
  return <Pressable onPress={onPress} style={styles.quickCard}><Text style={{ color, fontSize: 22, marginBottom: 8 }}>{icon}</Text><Text style={styles.cardTitle}>{title}</Text><Text style={styles.tiny}>{sub}</Text></Pressable>;
}
function Stat({ value, label, color }) {
  return <Card style={styles.statCard}><Text style={[styles.statValue, { color }]}>{value}</Text><Text style={styles.statLabel}>{label}</Text></Card>;
}

export default function App() {
  return <SafeAreaProvider><AppContent /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  background: { flex: 1 },
  topbar: { height: 66, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#1C2942" },
  brandMark: { width: 38, height: 38, borderRadius: 13, backgroundColor: "#183B48", alignItems: "center", justifyContent: "center", marginRight: 11, borderWidth: 1, borderColor: "#2D7774" },
  brand: { color: C.text, fontSize: 15, fontWeight: "900", letterSpacing: 1.4 },
  brandSub: { color: C.muted, fontSize: 8, letterSpacing: 1.5, marginTop: 3 },
  livePill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: "#142D34", borderWidth: 1, borderColor: "#285A5B" },
  dot: { width: 6, height: 6, borderRadius: 4, backgroundColor: C.mint },
  liveText: { color: C.mint, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  content: { padding: 20, paddingBottom: 32 },
  eyebrow: { color: C.mint, fontSize: 10, fontWeight: "800", letterSpacing: 2, marginBottom: 8 },
  heading: { color: C.text, fontSize: 29, fontWeight: "800", letterSpacing: -0.7 },
  subheading: { color: C.muted, fontSize: 13, marginTop: 6, lineHeight: 19 },
  hero: { borderRadius: 23, padding: 20, overflow: "hidden", marginBottom: 24, borderWidth: 1, borderColor: "#46558B" },
  heroOrb: { position: "absolute", width: 180, height: 180, borderRadius: 90, right: -65, top: -90, backgroundColor: "#5E8BFF", opacity: 0.13 },
  heroLabel: { color: "#C4D5FF", fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  progressRow: { flexDirection: "row", alignItems: "baseline", marginTop: 10 },
  progressNumber: { color: C.text, fontSize: 39, fontWeight: "800" },
  progressTotal: { color: "#9AA9D4", fontSize: 22 },
  progressCaption: { color: "#C0C9E5", marginLeft: 10, fontSize: 12 },
  track: { height: 7, borderRadius: 5, backgroundColor: "#131E3A", marginTop: 10, overflow: "hidden" },
  fill: { height: 7, borderRadius: 5, backgroundColor: C.mint },
  heroFoot: { color: "#C0C9E5", fontSize: 11, marginTop: 10 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12, marginTop: 2 },
  sectionTitle: { color: C.text, fontSize: 17, fontWeight: "800", marginBottom: 12 },
  link: { color: C.mint, fontSize: 12, fontWeight: "700" },
  card: { backgroundColor: C.panel, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 15, marginBottom: 12 },
  cardTitle: { color: C.text, fontSize: 14, fontWeight: "800" },
  muted: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 12 },
  tiny: { color: C.muted, fontSize: 10, lineHeight: 16, marginTop: 5 },
  emptyTitle: { color: C.text, fontSize: 15, fontWeight: "800" },
  btn: { backgroundColor: C.mint, borderRadius: 12, minHeight: 46, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, marginTop: 10 },
  btnText: { color: "#07151C", fontSize: 13, fontWeight: "900" },
  ghostBtn: { backgroundColor: "transparent", borderWidth: 1, borderColor: "#3B5273" },
  ghostText: { color: C.text },
  dangerBtn: { backgroundColor: "#482332" },
  smallBtn: { minHeight: 36 },
  medRow: { flexDirection: "row", alignItems: "center" },
  medIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#183B42", alignItems: "center", justifyContent: "center", marginRight: 12 },
  medTime: { color: C.mint, fontSize: 12, fontWeight: "800" },
  cardDivider: { height: 1, backgroundColor: C.line, marginVertical: 13 },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  takenBtn: { backgroundColor: "#153C3B", borderRadius: 9, paddingVertical: 9, paddingHorizontal: 13 },
  takenText: { color: C.mint, fontSize: 11, fontWeight: "800" },
  skipBtn: { backgroundColor: "#382D25", borderRadius: 9, paddingVertical: 9, paddingHorizontal: 13 },
  skipText: { color: C.orange, fontSize: 11, fontWeight: "800" },
  textAction: { padding: 7 },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  quickCard: { width: "48%", minHeight: 108, padding: 14, backgroundColor: C.panel, borderRadius: 16, borderWidth: 1, borderColor: C.line },
  nav: { height: 67, flexDirection: "row", justifyContent: "space-around", alignItems: "center", borderTopWidth: 1, borderTopColor: "#1D2A43", backgroundColor: "#0C1425", paddingBottom: 4 },
  navItem: { flex: 1, alignItems: "center", justifyContent: "center", height: 60, position: "relative" },
  navIcon: { fontSize: 21, fontWeight: "700" },
  navLabel: { fontSize: 9, marginTop: 3, fontWeight: "700" },
  navActive: { position: "absolute", bottom: 0, height: 2, width: 22, borderRadius: 2, backgroundColor: C.mint },
  statsRow: { flexDirection: "row", gap: 8, marginBottom: 22 },
  statCard: { flex: 1, padding: 12, alignItems: "center", marginBottom: 0 },
  statValue: { fontSize: 24, fontWeight: "900" },
  statLabel: { color: C.muted, fontSize: 8, letterSpacing: 0.6, marginTop: 4, textAlign: "center" },
  historyCard: { flexDirection: "row", alignItems: "center", gap: 11 },
  historyIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: "#183B42", alignItems: "center", justifyContent: "center" },
  status: { fontSize: 11, fontWeight: "800" },
  aiBanner: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 17, marginBottom: 15, borderWidth: 1, borderColor: "#4A4685" },
  chatBox: { gap: 10, marginBottom: 14 },
  bubble: { maxWidth: "90%", borderRadius: 16, padding: 13 },
  aiBubble: { alignSelf: "flex-start", backgroundColor: C.panel, borderWidth: 1, borderColor: C.line },
  userBubble: { alignSelf: "flex-end", backgroundColor: "#243B65", borderWidth: 1, borderColor: "#405D94" },
  bubbleLabel: { color: C.mint, fontSize: 8, fontWeight: "900", letterSpacing: 1, marginBottom: 5 },
  bubbleText: { color: C.text, fontSize: 12, lineHeight: 19 },
  chatInputRow: { flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 10 },
  sendBtn: { width: 47, height: 47, borderRadius: 14, backgroundColor: C.mint, alignItems: "center", justifyContent: "center" },
  avatar: { width: 70, height: 70, borderRadius: 25, backgroundColor: "#173D47", borderWidth: 1, borderColor: "#367D7B", alignSelf: "center", alignItems: "center", justifyContent: "center", marginBottom: 10 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fieldLabel: { color: C.muted, fontSize: 9, fontWeight: "900", letterSpacing: 1.1, marginBottom: 7 },
  input: { color: C.text, backgroundColor: "#0B1426", borderWidth: 1, borderColor: "#30415F", borderRadius: 11, paddingHorizontal: 13, paddingVertical: 12, fontSize: 13, minHeight: 45 },
  modalShade: { flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#111A2E", borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 22, paddingBottom: 30, maxHeight: "92%", borderWidth: 1, borderColor: "#344769" },
  modalHandle: { width: 42, height: 4, borderRadius: 4, backgroundColor: "#60718E", alignSelf: "center", marginBottom: 20 }
});
