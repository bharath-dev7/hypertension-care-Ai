"""Local calendar schedules and adherence. All times use the demo laptop's clock."""
from datetime import date, datetime, timedelta
import secrets


def local_time(value):
    return datetime.strptime(value, "%Y-%m-%dT%H:%M")


def add_schedule(state, name, data, now):
    clock = datetime.strptime(data["time"], "%H:%M").strftime("%H:%M")
    start = date.fromisoformat(data.get("start", now.date().isoformat()))
    if start > now.date():
        raise ValueError("Start must be today or earlier.")
    state["medicines"].append(dict(
        id=secrets.token_hex(8), name=name, time=clock, start=start.isoformat()
    ))


def record_dose(state, data, now):
    day = date.fromisoformat(data["day"]).isoformat()
    medicine = next((m for m in state["medicines"] if m["id"] == data["id"]), None)
    if not medicine or day > now.date().isoformat():
        raise ValueError()
    key = day + "/" + medicine["id"]
    if day < medicine.get("start", day) and key not in state["doses"]:
        raise ValueError()
    status = data["status"]
    if status == "Pending":
        state["doses"].pop(key, None)
        return
    if status not in ("Taken", "Skipped", "Missed"):
        raise ValueError()
    entry = dict(day=day, time=medicine["time"], name=medicine["name"], status=status)
    if status == "Taken":
        actual = local_time(data.get("takenAt") or now.isoformat(timespec="minutes"))
        if actual > now or actual.date() != date.fromisoformat(day):
            raise ValueError()
        entry["takenAt"] = actual.isoformat(timespec="minutes")
    state["doses"][key] = entry


def stop_schedule(state, key, now):
    medicine = next((m for m in state["medicines"] if m["id"] == key), None)
    if not medicine:
        raise ValueError()
    state["medicines"].remove(medicine)
    medicine["ended"] = now.isoformat(timespec="minutes")
    state.setdefault("stopped", []).append(medicine)


def adherence(state, now):
    """Include due slots plus early records. A missing log remains unconfirmed."""
    first = (now.date() - timedelta(days=6)).isoformat()
    today = now.date().isoformat()
    slots = {key: row for key, row in state["doses"].items()
             if first <= row["day"] <= today and row["status"] != "Pending"}
    for medicine in state["medicines"] + state.get("stopped", []):
        for offset in range(7):
            day = (now.date() - timedelta(days=offset)).isoformat()
            due = day + "T" + medicine["time"]
            if day < medicine.get("start", today) or due > now.isoformat() or due > medicine.get("ended", "9999"):
                continue
            key = day + "/" + medicine["id"]
            slots.setdefault(key, dict(day=day, time=medicine["time"], name=medicine["name"], status="Unlogged"))

    completed = [entry for entry in slots.values() if entry["status"] == "Taken"]
    delay = 0
    if completed:
        latest = max(completed, key=lambda entry: (entry["day"], entry["time"]))
        delay = None
        if latest.get("takenAt"):
            due = local_time(latest["day"] + "T" + latest["time"])
            elapsed = local_time(latest["takenAt"]) - due
            delay = max(0, int(elapsed.total_seconds() / 60))
    return dict(prescribed=len(slots), taken=len(completed), delay=delay,
                unlogged=sum(row["status"] == "Unlogged" for row in slots.values()),
                slots=[dict(entry, id=key.split("/", 1)[1]) for key, entry in sorted(
                    slots.items(), key=lambda item: (item[1]["day"], item[1]["time"]), reverse=True)])
