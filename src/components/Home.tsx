"use client";

import { useState } from "react";
import {
  Box,
  Typography,
  Paper,
  TextField,
  Slider,
  Collapse,
} from "@mui/material";

// --- Types ---
interface SlotData {
  booked: number;
}

interface DayConfig {
  [slot: string]: SlotData;
}

interface MonthConfig {
  [day: number]: DayConfig;
}

// --- Constants ---
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SEATS_PER_SLOT = 4;

const TIME_SLOTS = [
  { label: "09:00 - 10:30", key: "09:00" },
  { label: "11:00 - 12:30", key: "11:00" },
  { label: "13:00 - 14:30", key: "13:00" },
  { label: "15:00 - 16:30", key: "15:00" },
  { label: "17:00 - 18:30", key: "17:00" },
];

// Current month info — use fixed year/month to avoid hydration mismatch
// (Date() differs between server and client render)
const FIXED_YEAR = 2026;
const FIXED_MONTH = 6; // July (0-indexed)
const daysInMonth = new Date(FIXED_YEAR, FIXED_MONTH + 1, 0).getDate();
const firstDayOfWeek = (new Date(FIXED_YEAR, FIXED_MONTH, 1).getDay() + 6) % 7; // 0=Mon

function getOrdinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function getDayLabel(day: number): string {
  return `${getOrdinal(day)} of ${MONTHS[FIXED_MONTH]}`;
}

function isWeekend(day: number): boolean {
  const dow = (firstDayOfWeek + day - 1) % 7;
  return dow === 5 || dow === 6; // Sat=5, Sun=6
}

function generateMockData(): MonthConfig {
  const data: MonthConfig = {};
  // Use a deterministic seed to avoid hydration mismatch from Math.random()
  let seed = 42;
  const nextRand = () => {
    seed = (seed * 16807 + 0) % 2147483647;
    return seed / 2147483647;
  };
  for (let day = 1; day <= daysInMonth; day++) {
    data[day] = {};
    if (!isWeekend(day)) {
      for (const slot of TIME_SLOTS) {
        data[day][slot.key] = { booked: Math.floor(nextRand() * (SEATS_PER_SLOT + 1)) };
      }
    }
  }
  return data;
}

// Busyness ratio 0..1 for a day
function getDayBusyness(dayData: DayConfig): number {
  const slots = Object.values(dayData);
  if (slots.length === 0) return 0;
  const totalBooked = slots.reduce((s, v) => s + v.booked, 0);
  const totalCapacity = slots.length * SEATS_PER_SLOT;
  return totalBooked / totalCapacity;
}

// Color for busyness fill — blue with varying opacity based on busyness
function getBusynessBg(ratio: number): string {
  if (ratio <= 0) return "transparent";
  // 50% opacity blue, always the same color
  return `rgba(66, 165, 245, 0.5)`;
}

// Border color — always blue, darker when selected
function getDayBorderColor(_ratio: number, isSelected: boolean): string {
  if (isSelected) return "#1565C0";
  return "rgba(66, 165, 245, 0.5)";
}

function getSlotColor(seatsLeft: number): string {
  if (seatsLeft === 0) return "#FF7043";
  if (seatsLeft <= 1) return "#FFB74D";
  if (seatsLeft <= 2) return "#FFF176";
  return "#42A5F5";
}

// --- Component ---
export default function Home() {
  const [bookings, setBookings] = useState<MonthConfig>(() => generateMockData());
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<{ day: number; slot: string } | null>(null);
  const [configDay, setConfigDay] = useState<number>(1);

  // Build weeks grid with proper offset for first day
  const weeks: (number | null)[][] = [];
  let currentDay = 1;
  // First week: pad with nulls before the 1st
  const firstWeek: (number | null)[] = [];
  for (let i = 0; i < 7; i++) {
    if (i < firstDayOfWeek) {
      firstWeek.push(null);
    } else {
      firstWeek.push(currentDay);
      currentDay++;
    }
  }
  weeks.push(firstWeek);
  // Remaining weeks
  while (currentDay <= daysInMonth) {
    const week: (number | null)[] = [];
    for (let i = 0; i < 7; i++) {
      if (currentDay <= daysInMonth) {
        week.push(currentDay);
        currentDay++;
      } else {
        week.push(null);
      }
    }
    weeks.push(week);
  }

  // Find which week row the selected day is in
  const selectedWeekIdx = selectedDay
    ? weeks.findIndex((week) => week.includes(selectedDay))
    : -1;

  const handleDayClick = (day: number) => {
    if (isWeekend(day)) return;
    const dayData = bookings[day] || {};
    if (getDayBusyness(dayData) >= 1) return;
    setSelectedDay(selectedDay === day ? null : day);
    setSelectedSlot(null);
  };

  const handleSlotClick = (day: number, slotKey: string) => {
    // Deselect if already selected
    if (selectedSlot?.day === day && selectedSlot?.slot === slotKey) {
      setBookings((prev) => ({
        ...prev,
        [day]: {
          ...prev[day],
          [slotKey]: { booked: Math.max(0, (prev[day]?.[slotKey]?.booked ?? 0) - 1) },
        },
      }));
      setSelectedSlot(null);
      return;
    }
    const seatsLeft = SEATS_PER_SLOT - (bookings[day]?.[slotKey]?.booked ?? 0);
    if (seatsLeft <= 0) return;
    // If switching from another slot, free the old one
    if (selectedSlot) {
      setBookings((prev) => ({
        ...prev,
        [selectedSlot.day]: {
          ...prev[selectedSlot.day],
          [selectedSlot.slot]: { booked: Math.max(0, (prev[selectedSlot.day]?.[selectedSlot.slot]?.booked ?? 0) - 1) },
        },
      }));
    }
    // Book the new slot
    setBookings((prev) => ({
      ...prev,
      [day]: {
        ...prev[day],
        [slotKey]: { booked: (prev[day]?.[slotKey]?.booked ?? 0) + 1 },
      },
    }));
    setSelectedSlot({ day, slot: slotKey });
  };

  const handleConfigUpdate = (day: number, slotKey: string, value: number) => {
    setBookings((prev) => ({
      ...prev,
      [day]: {
        ...prev[day],
        [slotKey]: { booked: value },
      },
    }));
  };

  return (
    <Box sx={{ display: "flex", gap: 3, p: 3, minHeight: "100vh" }}>
      {/* Left: Calendar */}
      <Box sx={{ flex: 1 }}>
        <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
          {MONTHS[FIXED_MONTH]} {FIXED_YEAR}
        </Typography>

        {/* Weekday headers */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(7, 80px)",
            gap: 2,
            mb: 0.5,
            justifyContent: "center",
          }}
        >
          {WEEKDAYS.map((wd) => (
            <Typography
              key={wd}
              variant="caption"
              sx={{ fontWeight: 600, textAlign: "center" }}
              color="text.secondary"
            >
              {wd}
            </Typography>
          ))}
        </Box>

        {/* Calendar rows with expandable time slots */}
        {weeks.map((week, weekIdx) => (
          <Box key={weekIdx}>
            {/* Week row */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 80px)",
                gap: 2,
                mb: 0.5,
                justifyContent: "center",
              }}
            >
              {week.map((day, dayIdx) => {
                if (!day) return <Box key={dayIdx} />;

                const weekend = isWeekend(day);
                const dayData = bookings[day] || {};
                const busyness = weekend ? 0 : getDayBusyness(dayData);
                const isSelected = selectedDay === day;
                const borderColor = weekend
                  ? "#E0E0E0"
                  : getDayBorderColor(busyness, isSelected);

                const isFull = !weekend && busyness >= 1;

                return (
                  <Paper
                    key={dayIdx}
                    elevation={isSelected ? 4 : 0}
                    onClick={() => handleDayClick(day)}
                    sx={{
                      width: 80,
                      height: 60,
                      display: "flex",
                      flexDirection: "column",
                      overflow: "hidden",
                      cursor: (weekend || isFull) ? "default" : "pointer",
                      border: 1.5,
                      borderColor: borderColor,
                      borderRadius: 2,
                      opacity: (weekend || isFull) ? 0.4 : 1,
                      transition: "all 0.15s",
                      "&:hover": (weekend || isFull)
                        ? {}
                        : {
                            transform: "scale(1.05)",
                            boxShadow: 3,
                          },
                    }}
                  >
                    {/* Top: date number */}
                    {/* Top 1/3: date number */}
                    <Box
                      sx={{
                        height: "33%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Typography
                        sx={{ fontWeight: isSelected ? 700 : 500, fontSize: 14, lineHeight: 1 }}
                        color={weekend ? "text.disabled" : "text.primary"}
                      >
                        {day}
                      </Typography>
                    </Box>

                    {/* Divider */}
                    <Box sx={{ height: "1px", bgcolor: "#42A5F5", opacity: "0.5" }} />

                    {/* Bottom 2/3: busyness fill */}
                    <Box
                      sx={{
                        flex: 1,
                        position: "relative",
                        bgcolor: "#f5f5f5",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Box
                        sx={{
                          position: "absolute",
                          bottom: 0,
                          left: 0,
                          right: 0,
                          height: `${busyness * 100}%`,
                          bgcolor: getBusynessBg(busyness),
                          transition: "height 0.3s, background-color 0.3s",
                        }}
                      />
                      {isFull && (
                        <Typography
                          sx={{
                            position: "relative",
                            fontSize: 9,
                            fontWeight: 700,
                            color: "#fff",
                            textTransform: "uppercase",
                          }}
                        >
                          Full
                        </Typography>
                      )}
                    </Box>
                  </Paper>
                );
              })}
            </Box>

            {/* Expanded time slots row */}
            <Collapse in={selectedWeekIdx === weekIdx} timeout={300}>
              <Box
                sx={{
                  display: "flex",
                  gap: 1,
                  py: 1,
                  px: 0.5,
                  mb: 1,
                  justifyContent: "center",
                }}
              >
                {selectedDay &&
                  TIME_SLOTS.map((slot) => {
                    const booked = bookings[selectedDay]?.[slot.key]?.booked ?? 0;
                    const seatsLeft = SEATS_PER_SLOT - booked;
                    const isSlotSelected =
                      selectedSlot?.day === selectedDay &&
                      selectedSlot?.slot === slot.key;

                    return (
                      <Paper
                        key={slot.key}
                        elevation={isSlotSelected ? 4 : 1}
                        onClick={() => handleSlotClick(selectedDay, slot.key)}
                        sx={{
                          width: 70,
                          height: 50,
                          display: "flex",
                          flexDirection: "column",
                          overflow: "hidden",
                          cursor: seatsLeft > 0 ? "pointer" : "default",
                          border: 1.5,
                          borderColor: isSlotSelected
                            ? "#1565C0"
                            : getSlotColor(seatsLeft),
                          borderRadius: 2,
                          opacity: seatsLeft <= 0 ? 0.5 : 1,
                          transition: "all 0.15s",
                          "&:hover":
                            seatsLeft > 0
                              ? { transform: "scale(1.05)", boxShadow: 3 }
                              : {},
                        }}
                      >
                        {/* Top half: time */}
                        <Box sx={{ height: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <Typography sx={{ fontSize: 9, fontWeight: 600, lineHeight: 1 }}>
                            {slot.label}
                          </Typography>
                        </Box>
                        {/* Bottom half: seats left + checkmark */}
                        <Box sx={{ height: "50%", display: "flex", alignItems: "center", justifyContent: "center", bgcolor: getSlotColor(seatsLeft), opacity: 0.7, position: "relative" }}>
                          <Typography sx={{ fontSize: 10, fontWeight: 700, lineHeight: 1, color: "rgba(0,0,0,0.8)" }}>
                            {isSlotSelected ? "✓" : seatsLeft <= 0 ? "Full" : `${seatsLeft} left`}
                          </Typography>
                        </Box>
                      </Paper>
                    );
                  })}
              </Box>
            </Collapse>
          </Box>
        ))}

        {/* Bottom summary */}
        {selectedSlot && (
          <Box sx={{ mt: 2, p: 1.5, textAlign: "center", border: "1px solid #42A5F5", borderRadius: 1.5 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: "#1565C0" }}>
              ✓ Booked: Day {selectedSlot.day} — {TIME_SLOTS.find((s) => s.key === selectedSlot.slot)?.label}
            </Typography>
          </Box>
        )}
      </Box>

      {/* Right: Config panel */}
      <Paper
        elevation={2}
        sx={{
          width: 280,
          p: 2,
          alignSelf: "flex-start",
          position: "sticky",
          top: 16,
          borderRadius: 2,
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
          Mock Data Config
        </Typography>

        <TextField
          label={`Day (1-${daysInMonth})`}
          type="number"
          size="small"
          fullWidth
          value={configDay}
          onChange={(e) => {
            const v = Math.max(1, Math.min(daysInMonth, Number(e.target.value)));
            setConfigDay(v);
          }}
          slotProps={{ htmlInput: { min: 1, max: daysInMonth } }}
          sx={{ mb: 2 }}
        />

        {isWeekend(configDay) ? (
          <Typography variant="body2" color="text.secondary">
            Weekends have no slots.
          </Typography>
        ) : (
          TIME_SLOTS.map((slot) => {
            const booked = bookings[configDay]?.[slot.key]?.booked ?? 0;
            return (
              <Box key={slot.key} sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                  {slot.label}
                </Typography>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <Slider
                    value={booked}
                    min={0}
                    max={SEATS_PER_SLOT}
                    step={1}
                    onChange={(_, v) =>
                      handleConfigUpdate(configDay, slot.key, v as number)
                    }
                    size="small"
                    sx={{ flex: 1 }}
                  />
                  <Typography variant="caption" sx={{ minWidth: 30 }}>
                    {booked}/{SEATS_PER_SLOT}
                  </Typography>
                </Box>
              </Box>
            );
          })
        )}

        <Box sx={{ mt: 2, pt: 2, borderTop: "1px solid #E0E0E0" }}>
          <Typography variant="caption" sx={{ fontWeight: 600, mb: 1, display: "block" }}>
            Legend
          </Typography>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Box sx={{ width: 14, height: 14, border: "2px solid #42A5F5", borderRadius: 0.5 }} />
              <Typography variant="caption">Available</Typography>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Box sx={{ width: 14, height: 14, bgcolor: "#FFF176", borderRadius: 0.5 }} />
              <Typography variant="caption">Low demand</Typography>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Box sx={{ width: 14, height: 14, bgcolor: "#FFB74D", borderRadius: 0.5 }} />
              <Typography variant="caption">Moderate</Typography>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Box sx={{ width: 14, height: 14, bgcolor: "#FF7043", borderRadius: 0.5 }} />
              <Typography variant="caption">Busy</Typography>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Box sx={{ width: 14, height: 14, bgcolor: "#E0E0E0", borderRadius: 0.5 }} />
              <Typography variant="caption">Weekend (closed)</Typography>
            </Box>
          </Box>
        </Box>
      </Paper>
    </Box>
  );
}
