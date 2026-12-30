(() => {
  "use strict";

  const database =
    typeof supabaseClient !== "undefined"
      ? supabaseClient
      : window.supabaseClient;

  const TIMEZONE_KEY = "fubaoDisplayTimezone";
  const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

  const CATEGORY_NAMES = {
    study: "Học tập",
    catechism: "Giáo lý",
    work: "Công việc",
    personal: "Cá nhân",
    event: "Sự kiện",
  };

  const CALENDAR_OWNER_NAMES = {
    tioong: "TiOong",
    diquy: "DiQuy",
    poquy: "PoQuy",
  };

  const state = {
    userId: null,
    memberKey: null,
    calendarOwner: null,
    members: {},
    requestId: 0,
    view: "month",
    selectedDate: getTodayKey(),
    currentMonth: null,
    currentWeekStart: null,
    events: [],
    eventReadOnly: false,
  };

  const elements = {};

  document.addEventListener("DOMContentLoaded", initializeCalendar);

  async function initializeCalendar() {
    await window.fubaoTimezoneReady;
    state.selectedDate = getTodayKey();
    collectElements();
    setupCalendarColors();
    bindEvents();
    bindCalendarPageTools();
    window.addEventListener('fubao-timezone-change', () => {
      if (state.userId) refreshCalendar();
    });

    const selectedDate = dateFromKey(state.selectedDate);

    state.currentMonth = makeDate(
      selectedDate.getUTCFullYear(),
      selectedDate.getUTCMonth(),
      1
    );

    state.currentWeekStart = startOfWeek(selectedDate);

    if (!database) {
      showPageError("Không tìm thấy kết nối Supabase.");
      return;
    }

    const { data, error } = await database.auth.getUser();

    if (error || !data?.user) {
      showPageError("Bạn cần đăng nhập để xem thời gian biểu.");
      return;
    }

    state.userId = data.user.id;

    try {
      await loadCalendarMembers();

      state.calendarOwner = state.memberKey;

      updateCalendarOwnerUI();

      await refreshCalendar();
    } catch (error) {
      console.error(error);

      showPageError(
        error.message ||
        "Không thể xác định tài khoản lịch."
      );
    }

  }

  async function loadCalendarMembers() {
    const { data, error } = await database
      .from("calendar_members")
      .select("user_id, member_key");

    if (error) {
      throw error;
    }

    state.members = {};

    (data || []).forEach((member) => {
      state.members[member.member_key] =
        member.user_id;

      if (member.user_id === state.userId) {
        state.memberKey = member.member_key;
      }
    });

    if (!state.memberKey) {
      throw new Error(
        "Tài khoản chưa được đăng ký thời gian biểu."
      );
    }

    if (
      !state.members.tioong ||
      !state.members.diquy
    ) {
      throw new Error(
        "Chưa xác định đủ hai thành viên."
      );
    }

  }

  function collectElements() {
    const ids = [
      "calendarEventOwner",
      "calendarOwnerSelect",
      "calendarOwnerLabel",
      "calendarPreviousButton",
      "calendarNextButton",
      "calendarPeriodLabel",
      "calendarTodayButton",
      "calendarMonthView",
      "calendarMonthGrid",
      "calendarWeekView",
      "calendarWeekList",
      "calendarSelectedDateLabel",
      "calendarSelectedDayEvents",
      "calendarEmptyState",
      "calendarAddEventButton",
      "calendarEventModal",
      "calendarEventModalTitle",
      "calendarEventForm",
      "calendarEventId",
      "calendarEventTitle",
      "calendarEventDate",
      "calendarEventAllDay",
      "calendarEventTimeFields",
      "calendarEventStartTime",
      "calendarEventEndTime",
      "calendarEventCategory",
      "calendarEventReminder",
      "calendarEventNote",
      "calendarEventFormMessage",
      "calendarDeleteEventButton",
      "calendarSaveEventButton",
      "calendarEventShift",
    ];

    ids.push(...recurringIds);

    ids.forEach((id) => {
      elements[id] = document.getElementById(id);
    });

    elements.viewButtons = document.querySelectorAll(
      "[data-calendar-view]"
    );

    elements.closeModalButtons = document.querySelectorAll(
      "[data-calendar-close-modal]"
    );

  }

  function bindEvents() {
    bindRecurringEvents();

    elements.calendarEventShift.addEventListener(
      "change",
      applyWorkShift
    );

    [
      elements.calendarEventStartTime,
      elements.calendarEventEndTime,
    ].forEach((field) => {
      field.addEventListener("input", syncWorkShift);
    });

    [
      elements.calendarEventCategory,
      elements.calendarEventAllDay,
    ].forEach((field) => {
      field.addEventListener("change", syncWorkShift);
    });

    elements.calendarOwnerSelect.addEventListener(
      "change",
      async () => {
        if (!state.memberKey) {
          return;
        }

        const owner =
          elements.calendarOwnerSelect.value;

        if (
          !Object.hasOwn(
            CALENDAR_OWNER_NAMES,
            owner
          )
        ) {
          return;
        }

        state.calendarOwner = owner;

        updateCalendarOwnerUI();

        await refreshCalendar();
      }
    );
    elements.calendarPreviousButton.addEventListener("click", () => {
      if (state.view === "month") {
        state.currentMonth = makeDate(
          state.currentMonth.getUTCFullYear(),
          state.currentMonth.getUTCMonth() - 1,
          1
        );

        state.selectedDate = keyFromDate(state.currentMonth);
      } else {
        state.currentWeekStart = addDays(
          state.currentWeekStart,
          -7
        );

        state.selectedDate = keyFromDate(state.currentWeekStart);
      }

      refreshCalendar();
    });

    elements.calendarNextButton.addEventListener("click", () => {
      if (state.view === "month") {
        state.currentMonth = makeDate(
          state.currentMonth.getUTCFullYear(),
          state.currentMonth.getUTCMonth() + 1,
          1
        );

        state.selectedDate = keyFromDate(state.currentMonth);
      } else {
        state.currentWeekStart = addDays(
          state.currentWeekStart,
          7
        );

        state.selectedDate = keyFromDate(state.currentWeekStart);
      }

      refreshCalendar();
    });

    elements.calendarTodayButton.addEventListener("click", () => {
      state.selectedDate = getTodayKey();

      const today = dateFromKey(state.selectedDate);

      state.currentMonth = makeDate(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        1
      );

      state.currentWeekStart = startOfWeek(today);

      refreshCalendar();
    });

    elements.viewButtons.forEach((button) => {
      button.addEventListener("click", () => {
        state.view = button.dataset.calendarView;

        const selectedDate = dateFromKey(state.selectedDate);

        if (state.view === "week") {
          state.currentWeekStart = startOfWeek(selectedDate);
        } else {
          state.currentMonth = makeDate(
            selectedDate.getUTCFullYear(),
            selectedDate.getUTCMonth(),
            1
          );
        }

        updateViewButtons();
        refreshCalendar();
      });
    });

    elements.calendarAddEventButton.addEventListener("click", () => {
      openEventModal();
    });

    elements.calendarEventAllDay.addEventListener(
      "change",
      updateTimeFields
    );

    elements.calendarEventForm.addEventListener(
      "submit",
      saveEvent
    );

    elements.calendarDeleteEventButton.addEventListener(
      "click",
      deleteEvent
    );

    elements.closeModalButtons.forEach((button) => {
      button.addEventListener("click", closeEventModal);
    });

    document.addEventListener("keydown", (event) => {
      if (
        event.key === "Escape" &&
        !elements.calendarEventModal.hidden
      ) {
        closeEventModal();
      }
    });

  }

  function updateCalendarOwnerUI() {
    const owner = state.calendarOwner;

    elements.calendarOwnerLabel.textContent =
      CALENDAR_OWNER_NAMES[owner];

    elements.calendarOwnerLabel.className =
      `calendar-owner-label owner-${owner}`;

    elements.calendarOwnerSelect.value =
      owner;

    elements.calendarOwnerSelect.className =
      `calendar-owner-select owner-${owner}`;

    elements.calendarOwnerSelect.disabled =
      false;
    elements.calendarRecurringButton.disabled = false;

    elements.calendarAddEventButton.hidden =
      owner !== "poquy" &&
      owner !== state.memberKey;

  }

  async function refreshCalendar() {
    if (!state.userId || !state.calendarOwner) return;
    const requestId = ++state.requestId;
    const { startKey, endKey } = getVisibleRange();
    const sourceStart = keyFromDate(addDays(dateFromKey(startKey), -1));
    const sourceEnd = keyFromDate(addDays(dateFromKey(endKey), 1));
    const ownerIds = selectedOwnerIds();
    setCalendarLoading(true);
    state.events = [];
    renderCalendar();
    elements.calendarRecurrenceStatus.hidden = true;
    try {
      const [events, rules, exceptions] = await Promise.all([
        readAllRows(() => database.from('tioong_events').select('*')
          .in('user_id', ownerIds).gte('event_date', sourceStart).lte('event_date', sourceEnd)
          .order('event_date').order('start_time', { nullsFirst: true }).order('id')),
        readAllRows(() => database.from('calendar_recurring_rules').select('*')
          .in('user_id', ownerIds).lte('starts_on', sourceEnd)
          .or(`ends_on.is.null,ends_on.gte.${sourceStart}`).order('id')),
        readAllRows(() => database.from('calendar_recurring_exceptions').select('*')
          .in('user_id', ownerIds).gte('occurrence_date', sourceStart).lte('occurrence_date', sourceEnd)
          .order('occurrence_date').order('rule_id')),
      ]);
      if (requestId !== state.requestId) return;
      state.events = [...events, ...expandRecurring(rules, exceptions, sourceStart, sourceEnd)]
        .map(event => eventForDisplay(event))
        .filter(event => event.event_date >= startKey && event.event_date <= endKey)
        .sort((a, b) => a.event_date.localeCompare(b.event_date) ||
          Number(b.all_day) - Number(a.all_day) ||
          (a.start_time || '').localeCompare(b.start_time || '') ||
          a.title.localeCompare(b.title));
      elements.calendarEmptyState.querySelector('h3').textContent = 'Ngày này chưa có lịch';
      elements.calendarEmptyState.querySelector('p').textContent = 'Nhấn “Thêm lịch” để tạo lịch mới.';
      renderCalendar();
    } catch (error) {
      if (requestId !== state.requestId) return;
      console.error(error);
      elements.calendarRecurrenceStatus.textContent = error.message || 'Không tải được lịch. Hãy tải lại trang.';
      elements.calendarRecurrenceStatus.hidden = false;
      showPageError(error.message || 'Không tải được lịch.');
    } finally {
      if (requestId === state.requestId) setCalendarLoading(false);
    }
  }

  function getVisibleRange() {
    if (state.view === "week") {
      return {
        startKey: keyFromDate(state.currentWeekStart),
        endKey: keyFromDate(
          addDays(state.currentWeekStart, 6)
        ),
      };
    }

    const firstCell = startOfWeek(state.currentMonth);

    return {
      startKey: keyFromDate(firstCell),
      endKey: keyFromDate(addDays(firstCell, 41)),
    };

  }

  function renderCalendar() {
    updatePeriodLabel();

    if (state.view === "month") {
      renderMonthView();
    } else {
      renderWeekView();
    }

    renderSelectedDay();

  }

  function updateViewButtons() {
    elements.viewButtons.forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.calendarView === state.view
      );
    });

    elements.calendarMonthView.hidden =
      state.view !== "month";

    elements.calendarWeekView.hidden =
      state.view !== "week";

  }

  function updatePeriodLabel() {
    if (state.view === "month") {
      const month = state.currentMonth.getUTCMonth() + 1;
      const year = state.currentMonth.getUTCFullYear();

      elements.calendarPeriodLabel.textContent =
        `Tháng ${month}/${year}`;

      return;
    }

    const endDate = addDays(state.currentWeekStart, 6);

    elements.calendarPeriodLabel.textContent =
      `${formatShortDate(state.currentWeekStart)} – ` +
      `${formatShortDate(endDate, true)}`;

  }

  function getEventOwner(eventItem) {
    if (
      eventItem.user_id ===
      state.members.tioong
    ) {
      return "tioong";
    }

    if (
      eventItem.user_id ===
      state.members.diquy
    ) {
      return "diquy";
    }

    return "unknown";

  }

  function renderMonthView() {
    elements.calendarMonthGrid.replaceChildren();

    const firstCell = startOfWeek(state.currentMonth);
    const visibleMonth = state.currentMonth.getUTCMonth();
    const todayKey = getTodayKey();

    for (let index = 0; index < 42; index += 1) {
      const date = addDays(firstCell, index);
      const dateKey = keyFromDate(date);
      const dayEvents = eventsForDate(dateKey);

      const button = document.createElement("button");

      button.type = "button";
      button.className = "calendar-day-button";
      button.dataset.date = dateKey;

      button.classList.toggle(
        "outside-month",
        date.getUTCMonth() !== visibleMonth
      );

      button.classList.toggle(
        "today",
        dateKey === todayKey
      );

      button.classList.toggle(
        "selected",
        dateKey === state.selectedDate
      );

      const number = document.createElement("span");
      number.className = "calendar-day-number";
      number.textContent = String(date.getUTCDate());

      button.appendChild(number);

      if (dayEvents.length > 0) {
        const indicators = document.createElement("span");
        indicators.className = "calendar-day-indicators";

        dayEvents.slice(0, 3).forEach((eventItem) => {
          const dot = document.createElement("span");

          dot.className =
            `calendar-event-dot owner-${getEventOwner(eventItem)}`;

          dot.style.backgroundColor =
            (CALENDAR_COLORS[eventItem.color] || CALENDAR_COLORS.mint)[2];

          indicators.appendChild(dot);
        });

        button.appendChild(indicators);
      }

      button.addEventListener("click", () => {
        selectDate(dateKey);
      });

      elements.calendarMonthGrid.appendChild(button);
    }

  }

  function renderWeekView() {
    elements.calendarWeekList.replaceChildren();

    const todayKey = getTodayKey();

    for (let index = 0; index < 7; index += 1) {
      const date = addDays(state.currentWeekStart, index);
      const dateKey = keyFromDate(date);
      const dayEvents = eventsForDate(dateKey);

      const day = document.createElement("article");
      day.className = "calendar-week-day";

      day.classList.toggle(
        "today",
        dateKey === todayKey
      );

      day.classList.toggle(
        "selected",
        dateKey === state.selectedDate
      );

      const heading = document.createElement("button");

      heading.type = "button";
      heading.className = "calendar-week-day-heading";
      heading.textContent = formatWeekDay(date);

      heading.addEventListener("click", () => {
        selectDate(dateKey);
      });

      day.appendChild(heading);

      const eventContainer = document.createElement("div");
      eventContainer.className = "calendar-week-day-events";

      if (dayEvents.length === 0) {
        const emptyText = document.createElement("p");

        emptyText.className = "calendar-week-empty-text";
        emptyText.textContent = "Chưa có lịch";

        eventContainer.appendChild(emptyText);
      } else {
        dayEvents.forEach((eventItem) => {
          eventContainer.appendChild(
            createEventCard(eventItem, true)
          );
        });
      }

      day.appendChild(eventContainer);
      elements.calendarWeekList.appendChild(day);
    }

  }

  function selectDate(dateKey) {
    state.selectedDate = dateKey;

    const selectedDate = dateFromKey(dateKey);

    if (state.view === "month") {
      const selectedMonth =
        selectedDate.getUTCMonth();

      const selectedYear =
        selectedDate.getUTCFullYear();

      const isDifferentMonth =
        selectedMonth !==
        state.currentMonth.getUTCMonth() ||
        selectedYear !==
        state.currentMonth.getUTCFullYear();

      if (isDifferentMonth) {
        state.currentMonth = makeDate(
          selectedYear,
          selectedMonth,
          1
        );

        refreshCalendar();
        return;
      }
    }

    renderCalendar();

  }

  function renderSelectedDay() {
    const selectedDate =
      dateFromKey(state.selectedDate);

    const dayEvents =
      eventsForDate(state.selectedDate);

    elements.calendarSelectedDateLabel.textContent =
      formatFullDate(selectedDate);

    elements.calendarSelectedDayEvents.replaceChildren();

    elements.calendarEmptyState.hidden =
      dayEvents.length > 0;

    dayEvents.forEach((eventItem) => {
      elements.calendarSelectedDayEvents.appendChild(
        createEventCard(eventItem, false)
      );
    });

  }

  const CALENDAR_COLORS = {
    mint: ['Xanh mint', '#eaf6ef', '#78ac91'],
    pink: ['Hồng pastel', '#fcebf2', '#cc7c9f'],
    lavender: ['Tím lavender', '#f1edfb', '#a08bc5'],
    sky: ['Xanh trời', '#eaf3fc', '#7ca6cd'],
    cream: ['Vàng kem', '#fff7df', '#c4a35b'],
    peach: ['Cam đào', '#fff0e6', '#cf9776'],
  };

  const completionPending = new Set();

  function setupCalendarColors() {
    for (const [id, anchor] of [
      ['calendarEventColor', elements.calendarEventCategory.closest('label')],
      ['recurringColor', elements.recurringCategory.closest('label')],
    ]) {
      const field = document.createElement('div');
      field.className = 'calendar-form-field calendar-color-field';

      const title = document.createElement('span');
      title.id = `${id}Label`;
      title.textContent = 'Màu sắc';

      const select = document.createElement('select');
      select.id = id;
      select.hidden = true;

      const palette = document.createElement('div');
      palette.className = 'calendar-color-palette';
      palette.setAttribute('role', 'radiogroup');
      palette.setAttribute('aria-labelledby', title.id);

      for (const [value, [name, background, accent]] of Object.entries(CALENDAR_COLORS)) {
        select.add(new Option(name, value));

        const swatch = document.createElement('label');
        swatch.className = 'calendar-color-swatch';
        swatch.title = name;
        swatch.style.setProperty('--swatch-color', background);
        swatch.style.setProperty('--swatch-border', accent);

        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `${id}Palette`;
        radio.value = value;
        radio.setAttribute('aria-label', name);

        radio.addEventListener('change', () => {
          if (radio.checked && !select.disabled) {
            select.value = value;
          }
        });

        const chip = document.createElement('span');
        chip.className = 'calendar-color-chip';
        chip.setAttribute('aria-hidden', 'true');

        swatch.append(radio, chip);
        palette.append(swatch);
      }

      field.append(title, select, palette);
      anchor.after(field);
      elements[id] = select;
    }

    syncCalendarColors();
  }

  function syncCalendarColors() {
    for (const id of ['calendarEventColor', 'recurringColor']) {
      const select = elements[id];
      if (!select) continue;

      select.parentElement
        .querySelectorAll('input[type="radio"]')
        .forEach(radio => {
          radio.checked = radio.value === (select.value || 'mint');
          radio.disabled = select.disabled;
        });
    }
  }

  function applyCalendarColor(node, color) {
    const [, background, accent] =
      CALENDAR_COLORS[color] || CALENDAR_COLORS.mint;

    node.style.backgroundColor = background;
    node.style.borderLeftColor = accent;
    node.style.setProperty('--calendar-accent', accent);
  }

  function withCompletionButton(card, eventItem) {
    const source = eventItem._sourceEvent || eventItem;
    const key = `${source.user_id}:${source.id}`;

    const row = document.createElement('div');
    row.className = 'calendar-completion-row';
    row.classList.toggle('is-completed', source.is_completed === true);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'calendar-complete-button';
    toggle.textContent = source.is_completed ? '✓' : '○';

    toggle.setAttribute(
      'aria-pressed',
      String(source.is_completed === true)
    );
    toggle.setAttribute(
      'aria-label',
      source.is_completed ? 'Bỏ hoàn thành' : 'Đánh dấu hoàn thành'
    );

    toggle.disabled =
      source.user_id !== state.userId || completionPending.has(key);

    toggle.addEventListener(
      'click',
      () => toggleCalendarCompletion(source)
    );

    row.append(card, toggle);
    return row;
  }

  async function toggleCalendarCompletion(item) {
    const key = `${item.user_id}:${item.id}`;

    if (item.user_id !== state.userId || completionPending.has(key)) {
      return;
    }

    const previous = item.is_completed === true;
    const next = !previous;

    const display = value => {
      item.is_completed = value;

      state.events.forEach(event => {
        if (event.id === item.id && event.user_id === item.user_id) {
          event.is_completed = value;
          if (event._sourceEvent) {
            event._sourceEvent.is_completed = value;
          }
        }
      });

      renderCalendar();
    };

    completionPending.add(key);
    display(next);

    try {
      let result;

      if (item._rule) {
        result = await database
          .from('calendar_recurring_exceptions')
          .upsert({
            rule_id: item._rule.id,
            user_id: state.userId,
            occurrence_date: item.event_date,
            cancelled: false,
            title: item.title,
            note: item.note || '',
            category: item.category,
            start_time: item.start_time,
            end_time: item.end_time,
            timezone: item.timezone,
            reminder_minutes: item.reminder_minutes,
            color: item.color || 'mint',
            is_completed: next,
            updated_at: new Date().toISOString(),
          }, {
            onConflict: 'rule_id,occurrence_date',
          })
          .select('rule_id');
      } else {
        result = await database
          .from('tioong_events')
          .update({ is_completed: next })
          .eq('id', item.id)
          .eq('user_id', state.userId)
          .select('id');
      }

      if (result.error) throw result.error;

      if (!result.data?.length) {
        throw new Error('Không tìm thấy lịch để cập nhật.');
      }
    } catch (error) {
      display(previous);
      window.alert(error.message || 'Không lưu được trạng thái hoàn thành.');
    } finally {
      completionPending.delete(key);
      renderCalendar();
    }
  }

  function createEventCard(eventItem, compact) {
    const button = document.createElement("button");

    button.type = "button";

    const owner =
      getEventOwner(eventItem);

    button.className =
      `calendar-event-card category-${eventItem.category} owner-${owner}`;

    button.classList.toggle("compact", compact);

    const time = document.createElement("span");
    time.className = "calendar-event-time";

    time.textContent = eventItem.all_day
      ? "Cả ngày"
      : formatEventTime(eventItem);

    const title = document.createElement("strong");
    title.className = "calendar-event-title";
    title.textContent = eventItem.title;

    const category = document.createElement("span");
    category.className = "calendar-event-category";

    const categoryName =
      CATEGORY_NAMES[eventItem.category] ||
      "Sự kiện";

    const ownerName =
      CALENDAR_OWNER_NAMES[owner] ||
      "";

    category.textContent =
      state.calendarOwner === "poquy"
        ? `${ownerName} · ${categoryName}`
        : categoryName;

    if (eventItem._rule) category.textContent += ' · Lịch cố định';
    if (eventItem.timezone) {
      category.textContent += eventItem.timezone === 'Asia/Tokyo' ? ' · Giờ Nhật' : ' · Giờ VN';
    }
    button.append(time, title, category);

    button.addEventListener("click", () => {
      openEventModal(eventItem._sourceEvent || eventItem);
    });

    applyCalendarColor(button, eventItem.color);
    return withCompletionButton(button, eventItem);

  }

  const WORK_SHIFTS = {
    morning: {
      title: "Ca sáng",
      start: "07:00",
      end: "16:00",
    },
    midday: {
      title: "Ca trưa",
      start: "09:00",
      end: "18:00",
    },
    evening: {
      title: "Ca tối",
      start: "13:00",
      end: "21:00",
    },
  };

  function applyWorkShift() {
    if (state.eventReadOnly) {
      return;
    }

    const shift =
      WORK_SHIFTS[elements.calendarEventShift.value];

    // Chọn Tùy chỉnh: giữ nguyên nội dung đang nhập.
    if (!shift) {
      return;
    }

    const titleField = elements.calendarEventTitle;
    const currentTitle = titleField.value.trim();

    const isShiftTitle = Object.values(WORK_SHIFTS)
      .some((item) => item.title === currentTitle);

    // Giữ tên người dùng đã nhập; chỉ đổi tên ca tự động.
    if (!currentTitle || isShiftTitle) {
      titleField.value = shift.title;
    }

    elements.calendarEventAllDay.checked = false;
    elements.calendarEventStartTime.value = shift.start;
    elements.calendarEventEndTime.value = shift.end;
    elements.calendarEventCategory.value = "work";

    updateTimeFields();

  }

  function syncWorkShift() {
    const isWork =
      elements.calendarEventCategory.value === "work";

    const allDay =
      elements.calendarEventAllDay.checked;

    const start =
      elements.calendarEventStartTime.value;

    const end =
      elements.calendarEventEndTime.value;

    const matchedShift = Object.entries(WORK_SHIFTS)
      .find(([, shift]) =>
        isWork &&
        !allDay &&
        shift.start === start &&
        shift.end === end
      );

    elements.calendarEventShift.value =
      matchedShift ? matchedShift[0] : "";

  }

  function openEventModal(eventItem = null) {
    recurringState.occurrence = eventItem?._rule ? eventItem : null;
    state.editingEventTimezone = eventItem?.timezone || getDisplayTimezone();
    elements.calendarEventForm.reset();
    elements.calendarEventColor.value = eventItem?.color || 'mint';
    setFormMessage("");

    const owner = eventItem
      ? getEventOwner(eventItem)
      : state.memberKey;

    state.eventReadOnly = eventItem
      ? eventItem.user_id !== state.userId
      : false;

    elements.calendarEventOwner.value =
      owner;

    if (eventItem) {
      elements.calendarEventModalTitle.textContent =
        state.eventReadOnly
          ? "Chi tiết lịch"
          : "Sửa lịch";

      elements.calendarEventId.value =
        eventItem.id;

      elements.calendarEventTitle.value =
        eventItem.title || "";

      elements.calendarEventDate.value =
        eventItem.event_date;

      elements.calendarEventAllDay.checked =
        Boolean(eventItem.all_day);

      elements.calendarEventStartTime.value =
        shortTime(eventItem.start_time);

      elements.calendarEventEndTime.value =
        shortTime(eventItem.end_time);

      elements.calendarEventCategory.value =
        eventItem.category || "event";

      elements.calendarEventReminder.value =
        eventItem.reminder_minutes == null
          ? ""
          : String(eventItem.reminder_minutes);

      elements.calendarEventNote.value =
        eventItem.note || "";

      elements.calendarDeleteEventButton.hidden =
        state.eventReadOnly;
    } else {
      elements.calendarEventModalTitle.textContent =
        "Thêm lịch";

      elements.calendarEventId.value = "";

      elements.calendarEventDate.value =
        state.selectedDate;

      elements.calendarEventStartTime.value =
        "09:00";

      elements.calendarEventEndTime.value =
        "10:00";

      elements.calendarEventCategory.value =
        "study";

      elements.calendarDeleteEventButton.hidden = true;
    }

    updateEventFormPermissions();
    syncCalendarColors();
    syncWorkShift();

    const occurrence = recurringState.occurrence;
    elements.calendarEditSeriesButton.hidden = !occurrence || state.eventReadOnly ||
      occurrence.event_date < todayInZone(occurrence.timezone);
    elements.calendarRestoreOccurrenceButton.hidden = !occurrence?._exception || state.eventReadOnly;
    elements.calendarDeleteEventButton.textContent = occurrence ? 'Bỏ riêng ngày này' : 'Xóa lịch';
    elements.calendarEventDate.disabled = state.eventReadOnly || Boolean(occurrence);
    elements.calendarEventAllDay.disabled = state.eventReadOnly || Boolean(occurrence);
    elements.calendarEventAllDay.closest('label').hidden = Boolean(occurrence);
    if (occurrence) {
      elements.calendarEventModalTitle.textContent = state.eventReadOnly ? 'Chi tiết lịch' : 'Sửa riêng ngày này';
    }

    elements.calendarEventModal.hidden = false;

    document.body.classList.add(
      "calendar-modal-open"
    );

    window.setTimeout(() => {
      elements.calendarEventTitle.focus();
    }, 50);

  }

  function updateEventFormPermissions() {
    const readOnly = state.eventReadOnly;

    const fields = [
      elements.calendarEventShift,
      elements.calendarEventTitle,
      elements.calendarEventDate,
      elements.calendarEventAllDay,
      elements.calendarEventStartTime,
      elements.calendarEventEndTime,
      elements.calendarEventCategory,
      elements.calendarEventReminder,
      elements.calendarEventNote,
      elements.calendarEventColor,
    ];

    fields.forEach((field) => {
      field.disabled = readOnly;
    });

    elements.calendarEventOwner.disabled = true;

    elements.calendarSaveEventButton.hidden =
      readOnly;

    elements.calendarDeleteEventButton.hidden =
      readOnly ||
      !elements.calendarEventId.value;

    updateTimeFields();

  }

  function closeEventModal() {
    if (recurringState.saving) return;
    elements.calendarEventModal.hidden = true;

    document.body.classList.remove(
      "calendar-modal-open"
    );

    setFormMessage("");

  }

  function updateTimeFields() {
    const allDay =
      elements.calendarEventAllDay.checked;

    const disabled =
      allDay || state.eventReadOnly;

    elements.calendarEventTimeFields.classList.toggle(
      "disabled",
      allDay
    );

    elements.calendarEventStartTime.disabled =
      disabled;

    elements.calendarEventEndTime.disabled =
      disabled;

  }

  async function saveEvent(event) {
    event.preventDefault();
    if (recurringState.occurrence) {
      await saveOccurrence();
      return;
    }

    if (
      state.eventReadOnly ||
      !state.memberKey
    ) {
      return;
    }

    const title =
      elements.calendarEventTitle.value.trim();

    const eventDate =
      elements.calendarEventDate.value;

    const allDay =
      elements.calendarEventAllDay.checked;

    const startTime =
      elements.calendarEventStartTime.value;

    const endTime =
      elements.calendarEventEndTime.value;

    if (!title || !eventDate) {
      setFormMessage(
        "Bạn hãy nhập tên lịch và ngày.",
        true
      );
      return;
    }

    if (!allDay && !startTime) {
      setFormMessage(
        "Bạn hãy chọn giờ bắt đầu.",
        true
      );
      return;
    }

    if (
      !allDay &&
      endTime &&
      endTime <= startTime
    ) {
      setFormMessage(
        "Giờ kết thúc phải sau giờ bắt đầu.",
        true
      );
      return;
    }

    const reminderValue =
      elements.calendarEventReminder.value;

    const payload = {
      user_id: state.userId,
      color: elements.calendarEventColor.value,
      event_date: eventDate,
      all_day: allDay,
      start_time: allDay ? null : startTime,
      end_time:
        allDay || !endTime ? null : endTime,
      timezone: state.editingEventTimezone || getDisplayTimezone(),
      title,
      note:
        elements.calendarEventNote.value.trim() ||
        "",
      category:
        elements.calendarEventCategory.value,
      reminder_minutes: reminderValue
        ? Number(reminderValue)
        : null,
    };

    setSaving(true);

    const eventId =
      elements.calendarEventId.value;

    let result;

    if (eventId) {
      result = await database
        .from("tioong_events")
        .update(payload)
        .eq("id", eventId)
        .eq("user_id", state.userId);
    } else {
      result = await database
        .from("tioong_events")
        .insert(payload);
    }

    setSaving(false);

    if (result.error) {
      console.error(result.error);

      setFormMessage(
        result.error.message ||
        "Không thể lưu lịch.",
        true
      );

      return;
    }

    state.selectedDate = eventDate;

    const savedDate = dateFromKey(eventDate);

    state.currentMonth = makeDate(
      savedDate.getUTCFullYear(),
      savedDate.getUTCMonth(),
      1
    );

    state.currentWeekStart =
      startOfWeek(savedDate);

    closeEventModal();
    await refreshCalendar();

  }

  async function deleteEvent() {
    if (recurringState.occurrence) {
      if (state.eventReadOnly || recurringState.saving) return;
      if (window.confirm('Bỏ riêng ngày này? Các ngày khác vẫn giữ nguyên.')) {
        await saveOccurrence(true);
      }
      return;
    }
    if (
      state.eventReadOnly ||
      !state.memberKey
    ) {
      return;
    }
    const eventId =
      elements.calendarEventId.value;

    if (!eventId) {
      return;
    }

    const confirmed = window.confirm(
      "Bạn có chắc muốn xóa lịch này không?"
    );

    if (!confirmed) {
      return;
    }

    elements.calendarDeleteEventButton.disabled = true;

    const { error } = await database
      .from("tioong_events")
      .delete()
      .eq("id", eventId)
      .eq("user_id", state.userId);

    elements.calendarDeleteEventButton.disabled = false;

    if (error) {
      console.error(error);

      setFormMessage(
        error.message ||
        "Không thể xóa lịch.",
        true
      );

      return;
    }

    closeEventModal();
    await refreshCalendar();

  }

  function eventsForDate(dateKey) {
    return state.events.filter(
      (item) => item.event_date === dateKey
    );
  }

  function setSaving(saving) {
    elements.calendarSaveEventButton.disabled = saving;
    elements.calendarDeleteEventButton.disabled = saving;
    elements.calendarRestoreOccurrenceButton.disabled = saving;
    elements.calendarEditSeriesButton.disabled = saving;

    elements.calendarSaveEventButton.textContent =
      saving ? "Đang lưu..." : "Lưu lịch";

  }

  function setCalendarLoading(loading) {
    elements.calendarPeriodLabel.classList.toggle(
      "loading",
      loading
    );
  }

  function setFormMessage(message, isError = false) {
    elements.calendarEventFormMessage.textContent =
      message;

    elements.calendarEventFormMessage.classList.toggle(
      "error",
      isError
    );

  }

  function showPageError(message) {
    elements.calendarSelectedDayEvents.replaceChildren();
    elements.calendarEmptyState.hidden = false;

    elements.calendarEmptyState
      .querySelector("h3")
      .textContent = "Không thể tải lịch";

    elements.calendarEmptyState
      .querySelector("p")
      .textContent = message;

  }

  function formatEventTime(eventItem) {
    const start = shortTime(eventItem.start_time);
    const end = shortTime(eventItem.end_time);

    const suffix = eventItem._displayEndDate && eventItem._displayEndDate !== eventItem.event_date
      ? ' (+1 ngày)' : '';
    return end ? `${start}–${end}${suffix}` : start;

  }

  function shortTime(value) {
    return value
      ? String(value).slice(0, 5)
      : "";
  }

  function formatFullDate(date) {
    const text = new Intl.DateTimeFormat(
      "vi-VN",
      {
        weekday: "long",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "UTC",
      }
    ).format(date);

    return text.charAt(0).toUpperCase() +
      text.slice(1);

  }

  function formatWeekDay(date) {
    const text = new Intl.DateTimeFormat(
      "vi-VN",
      {
        weekday: "long",
        day: "2-digit",
        month: "2-digit",
        timeZone: "UTC",
      }
    ).format(date);

    return text.charAt(0).toUpperCase() +
      text.slice(1);

  }

  function formatShortDate(
    date,
    includeYear = false
  ) {
    return new Intl.DateTimeFormat(
      "vi-VN",
      {
        day: "2-digit",
        month: "2-digit",
        ...(includeYear
          ? { year: "numeric" }
          : {}),
        timeZone: "UTC",
      }
    ).format(date);
  }

  // Lịch cố định: ngày và giờ luôn theo múi giờ lưu trên lịch.
  const recurringState = {
    rules: [], exceptions: [], editingRule: null,
    occurrence: null, saving: false, listRequest: 0,
  };
  const recurringIds = [
    'calendarRecurringButton', 'calendarRecurrenceStatus', 'calendarRecurringDialog',
    'calendarRecurringClose', 'calendarRecurringTitle', 'calendarRecurringListView',
    'calendarRecurringOwner', 'calendarRecurringAdd', 'calendarRecurringReload',
    'calendarRecurringList', 'calendarRecurringListMessage', 'calendarRecurringForm',
    'calendarRecurringEditHint', 'calendarRecurringMessage', 'calendarRecurringBack',
    'calendarRecurringSave', 'recurringTitle', 'recurringShift', 'recurringStartTime',
    'recurringEndTime', 'recurringCategory', 'recurringReminder', 'recurringInterval',
    'recurringTimezone', 'recurringFrom', 'recurringFromLabel', 'recurringTo', 'recurringNote',
    'calendarEditSeriesButton', 'calendarRestoreOccurrenceButton',
  ];

  async function readAllRows(queryFactory) {
    const rows = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await queryFactory().range(offset, offset + 499);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < 500) return rows;
    }
  }

  function selectedOwnerIds() {
    return state.calendarOwner === 'poquy'
      ? [state.members.tioong, state.members.diquy]
      : [state.members[state.calendarOwner]];
  }

  function todayInZone(timezone) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date()).map(part => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }

  function ruleOccursOn(rule, dateKey) {
    if (!rule.enabled || dateKey < rule.starts_on ||
      (rule.ends_on && dateKey > rule.ends_on)) return false;
    const date = dateFromKey(dateKey);
    const weekday = date.getUTCDay() || 7;
    const weeks = Math.round((startOfWeek(date) -
      startOfWeek(dateFromKey(rule.starts_on))) / 604800000);
    return rule.weekdays.map(Number).includes(weekday) &&
      weeks % Number(rule.interval_weeks) === 0;
  }

  function expandRecurring(rules, exceptions, startKey, endKey) {
    const lookup = new Map(exceptions.map(item =>
      [`${item.rule_id}:${item.occurrence_date}`, item]));
    const result = [];
    for (const rule of rules) {
      for (let date = dateFromKey(startKey); keyFromDate(date) <= endKey;
        date = addDays(date, 1)) {
        const key = keyFromDate(date);
        if (!ruleOccursOn(rule, key)) continue;
        const exception = lookup.get(`${rule.id}:${key}`);
        if (exception?.cancelled) continue;
        result.push({
          ...rule, ...(exception || {}),
          color: exception?.color || rule.color || 'mint',
          id: `recurring:${rule.id}:${key}`, user_id: rule.user_id,
          event_date: key, all_day: false,
          _rule: rule, _exception: exception || null,
        });
      }
    }
    return result;
  }

  function bindRecurringEvents() {
    elements.calendarRecurringButton.addEventListener('click', openRecurringList);
    elements.calendarRecurringClose.addEventListener('click', () => {
      if (!recurringState.saving) elements.calendarRecurringDialog.close();
    });
    elements.calendarRecurringDialog.addEventListener('cancel', event => {
      if (recurringState.saving) event.preventDefault();
    });
    elements.calendarRecurringDialog.addEventListener('close', () => {
      document.body.classList.remove('calendar-modal-open');
      elements.calendarRecurringButton.focus();
    });
    elements.calendarRecurringAdd.addEventListener('click', () => openRecurringEditor());
    elements.calendarRecurringReload.addEventListener('click', loadRecurringList);
    elements.calendarRecurringBack.addEventListener('click', () => {
      if (!recurringState.saving) showRecurringList();
    });
    elements.calendarRecurringForm.addEventListener('submit', saveRecurringRule);
    elements.recurringShift.addEventListener('change', () => {
      const shift = WORK_SHIFTS[elements.recurringShift.value];
      if (!shift) return;
      const title = elements.recurringTitle.value.trim();
      if (!title || Object.values(WORK_SHIFTS).some(item => item.title === title)) {
        elements.recurringTitle.value = shift.title;
      }
      elements.recurringStartTime.value = shift.start;
      elements.recurringEndTime.value = shift.end;
      elements.recurringCategory.value = 'work';
    });
    ['recurringStartTime', 'recurringEndTime', 'recurringCategory'].forEach(id => {
      elements[id].addEventListener('input', syncRecurringShift);
      elements[id].addEventListener('change', syncRecurringShift);
    });
    elements.calendarEditSeriesButton.addEventListener('click', () => {
      const occurrence = recurringState.occurrence;
      if (!occurrence || occurrence.user_id !== state.userId) return;
      const from = occurrence.event_date;
      closeEventModal();
      elements.calendarRecurringDialog.showModal();
      document.body.classList.add('calendar-modal-open');
      openRecurringEditor(occurrence._rule, from);
    });
    elements.calendarRestoreOccurrenceButton.addEventListener('click', async () => {
      const item = recurringState.occurrence;
      if (!item || item.user_id !== state.userId || recurringState.saving) return;
      if (!window.confirm('Khôi phục ngày này theo lịch cố định?')) return;
      try {
        recurringState.saving = true;
        setSaving(true);
        await deleteException(item._rule.id, item.event_date);
        recurringState.saving = false;
        closeEventModal();
        await refreshCalendar();
      } catch (error) {
        setFormMessage(error.message || 'Không thể khôi phục lịch.', true);
      } finally {
        recurringState.saving = false;
        setSaving(false);
      }
    });
  }

  function syncRecurringShift() {
    const match = Object.entries(WORK_SHIFTS).find(([, shift]) =>
      elements.recurringCategory.value === 'work' &&
      elements.recurringStartTime.value === shift.start &&
      elements.recurringEndTime.value === shift.end);
    elements.recurringShift.value = match ? match[0] : '';
  }

  function showRecurringList() {
    elements.calendarRecurringForm.hidden = true;
    elements.calendarRecurringListView.hidden = false;
    elements.calendarRecurringTitle.textContent = 'Lịch cố định';
  }

  function openRecurringList() {
    if (!state.memberKey) return;
    showRecurringList();
    if (!elements.calendarRecurringDialog.open) elements.calendarRecurringDialog.showModal();
    document.body.classList.add('calendar-modal-open');
    loadRecurringList();
  }

  async function loadRecurringList() {
    const request = ++recurringState.listRequest;
    const ids = selectedOwnerIds();
    elements.calendarRecurringOwner.textContent =
      `${CALENDAR_OWNER_NAMES[state.calendarOwner]} · Chỉ chủ lịch được chỉnh sửa.`;
    elements.calendarRecurringAdd.hidden =
      state.calendarOwner !== 'poquy' && state.calendarOwner !== state.memberKey;
    elements.calendarRecurringList.replaceChildren();
    elements.calendarRecurringListMessage.textContent = 'Đang tải…';
    try {
      const [rules, exceptions] = await Promise.all([
        readAllRows(() => database.from('calendar_recurring_rules').select('*')
          .in('user_id', ids).order('starts_on').order('id')),
        readAllRows(() => database.from('calendar_recurring_exceptions').select('*')
          .in('user_id', ids).order('occurrence_date').order('rule_id')),
      ]);
      if (request !== recurringState.listRequest) return;
      recurringState.rules = rules;
      recurringState.exceptions = exceptions;
      elements.calendarRecurringListMessage.textContent = rules.length ? '' : 'Chưa có lịch cố định.';
      renderRecurringList();
    } catch (error) {
      if (request === recurringState.listRequest) {
        elements.calendarRecurringListMessage.textContent = error.message || 'Không tải được lịch cố định.';
      }
    }
  }

  function uiNode(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function actionButton(label, action) {
    const button = uiNode('button', label);
    button.type = 'button';
    button.addEventListener('click', action);
    return button;
  }


  function eventForDisplay(event, targetZone = getDisplayTimezone()) {
    if (event.all_day || !event.start_time) return event;
    const sourceZone = event.timezone || DEFAULT_TIMEZONE;
    const offset = sourceZone === 'Asia/Tokyo' ? '+09:00' : '+07:00';
    const convert = time => {
      const instant = new Date(`${event.event_date}T${String(time).slice(0, 8)}${offset}`);
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: targetZone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(instant).map(part => [part.type, part.value]));
      return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
    };
    const start = convert(event.start_time);
    const end = event.end_time ? convert(event.end_time) : null;
    return {
      ...event, event_date: start.date, start_time: start.time,
      end_time: end?.time || null, timezone: targetZone,
      _displayEndDate: end?.date, _sourceEvent: event
    };
  }

  function recurringIconButton(label, kind, action) {
    const button = actionButton('', action);
    button.className = 'recurring-icon-button';
    button.title = label;
    button.setAttribute('aria-label', label);
    const paths = {
      edit: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4Z'],
      pause: ['M8 5v14', 'M16 5v14'],
      play: ['m8 5 11 7-11 7Z'],
      delete: ['M3 6h18', 'M9 6V3h6v3', 'm5 6 1 15h12l1-15', 'M10 10v7', 'M14 10v7'],
    };
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [name, value] of Object.entries({
      viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round',
      'stroke-linejoin': 'round', 'aria-hidden': 'true'
    })) svg.setAttribute(name, value);
    for (const d of paths[kind]) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d); svg.append(path);
    }
    button.append(svg);
    return button;
  }

  async function deleteRecurringRule(rule) {
    if (rule.user_id !== state.userId || recurringState.saving) return;
    if (!window.confirm(`Xóa lịch cố định “${rule.title}”?\nToàn bộ ngày thuộc mục này và các chỉnh sửa riêng sẽ bị xóa. Không thể hoàn tác.`)) return;
    setRecurringBusy(true);
    try {
      const { data, error } = await database.from('calendar_recurring_rules')
        .delete().eq('id', rule.id).eq('user_id', state.userId)
        .eq('updated_at', rule.updated_at).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Lịch đã thay đổi. Hãy tải lại danh sách rồi thử lại.');
      await Promise.all([loadRecurringList(), refreshCalendar()]);
    } catch (error) {
      elements.calendarRecurringListMessage.textContent = error.message || 'Không xóa được lịch.';
    } finally { setRecurringBusy(false); }
  }

  function renderRecurringList() {
    elements.calendarRecurringList.replaceChildren();
    for (const rule of recurringState.rules) {
      const owner = getEventOwner(rule);
      const canEdit = rule.user_id === state.userId;
      const today = todayInZone(rule.timezone);
      const ended = rule.ends_on && rule.ends_on < today;
      const card = uiNode('article', null, `recurring-card owner-${owner}`);
      applyCalendarColor(card, rule.color);
      card.append(uiNode('h3', rule.title));
      const weekdays = [...new Set(rule.weekdays.map(Number))].sort((a, b) => a - b)
        .map(day => day === 7 ? 'CN' : `T${day + 1}`).join(', ');
      card.append(uiNode('p', `${CALENDAR_OWNER_NAMES[owner]} · ${shortTime(rule.start_time)}–${shortTime(rule.end_time)}`));
      card.append(uiNode('p', `${weekdays} · ${rule.interval_weeks === 2 ? 'Mỗi 2 tuần' : 'Hằng tuần'}`));
      card.append(uiNode('p', `${rule.starts_on} → ${rule.ends_on || 'Không giới hạn'} · Giờ lưu: ${rule.timezone === 'Asia/Tokyo' ? 'Nhật' : 'Việt Nam'}`));
      card.append(uiNode('p', `${ended ? 'Đã kết thúc' : rule.enabled ? 'Đang bật' : 'Tạm dừng'} · ${rule.reminder_minutes == null ? 'Không nhắc' : rule.reminder_minutes === 0 ? 'Nhắc đúng giờ' : `Nhắc trước ${rule.reminder_minutes} phút`}`));
      if (canEdit) {
        const actions = uiNode('div', null, 'recurring-icon-actions');
        const edit = recurringIconButton('Sửa từ ngày…', 'edit', () => openRecurringEditor(rule));
        const toggle = recurringIconButton(rule.enabled ? 'Tạm dừng' : 'Bật lại',
          rule.enabled ? 'pause' : 'play', () => toggleRecurringRule(rule));
        edit.disabled = ended || recurringState.saving;
        toggle.disabled = ended || recurringState.saving;
        const remove = recurringIconButton('Xóa lịch cố định', 'delete', () => deleteRecurringRule(rule));
        remove.classList.add('recurring-delete');
        remove.disabled = recurringState.saving;
        actions.append(edit, toggle, remove);
        card.append(actions);
        card.classList.add('has-icon-actions');
      }
      const overrides = recurringState.exceptions.filter(item => item.rule_id === rule.id);
      if (overrides.length) {
        const details = uiNode('details');
        details.append(uiNode('summary', `Ngày đã thay đổi (${overrides.length})`));
        overrides.forEach(item => {
          const row = uiNode('div', null, 'recurring-exception');
          row.append(uiNode('p', `${item.occurrence_date} · ${item.cancelled ? 'Đã bỏ ngày này' : `${shortTime(item.start_time)}–${shortTime(item.end_time)} · ${item.title}`}`));
          if (canEdit) row.append(actionButton('Khôi phục ngày này', () => restoreFromList(item)));
          details.append(row);
        });
        card.append(details);
      }
      elements.calendarRecurringList.append(card);
    }
  }

  function openRecurringEditor(rule = null, from = null) {
    if (!state.memberKey || (rule && rule.user_id !== state.userId)) return;
    recurringState.editingRule = rule;
    const form = elements.calendarRecurringForm;
    form.reset();
    elements.calendarRecurringMessage.textContent = '';
    elements.calendarRecurringListView.hidden = true;
    form.hidden = false;
    elements.calendarRecurringTitle.textContent = rule ? 'Sửa lịch cố định' : 'Thêm lịch cố định';
    const timezone = getDisplayTimezone();
    const today = todayInZone(timezone);
    const minFrom = rule ? [rule.starts_on, today, todayInZone(rule.timezone)].sort().at(-1) : today;
    elements.recurringFrom.min = minFrom;
    elements.recurringFrom.max = rule?.ends_on || '';
    elements.recurringFrom.value = from && from >= minFrom ? from : minFrom;
    elements.recurringFromLabel.textContent = rule ? 'Thay đổi từ ngày' : 'Bắt đầu áp dụng';
    elements.calendarRecurringEditHint.textContent = rule
      ? 'Các ngày trước mốc này giữ nguyên. Ngoại lệ đã đặt được giữ lại; chu kỳ 2 tuần tính lại từ tuần của mốc mới.'
      : `Lịch thuộc ${CALENDAR_OWNER_NAMES[state.memberKey]}. Chọn các ngày cần lặp.`;
    elements.recurringTitle.value = rule?.title || '';
    elements.recurringStartTime.value = shortTime(rule?.start_time) || '07:00';
    elements.recurringEndTime.value = shortTime(rule?.end_time) || '16:00';
    elements.recurringCategory.value = rule?.category || 'work';
    elements.recurringTimezone.value = timezone;
    elements.recurringInterval.value = String(rule?.interval_weeks || 1);
    elements.recurringTo.value = rule?.ends_on || '';
    elements.recurringReminder.value = rule?.reminder_minutes == null ? '' : String(rule.reminder_minutes);
    elements.recurringNote.value = rule?.note || '';
    elements.recurringColor.value = rule?.color || 'mint';
    syncCalendarColors();
    form.querySelectorAll('[name="recurringWeekday"]').forEach(input => {
      input.checked = (rule?.weekdays || [1, 2, 3, 4, 5]).map(Number).includes(Number(input.value));
    });
    syncRecurringShift();
    elements.recurringTitle.focus();
  }

  function setRecurringBusy(busy) {
    recurringState.saving = busy;
    elements.calendarRecurringSave.disabled = busy;
    elements.calendarRecurringBack.disabled = busy;
    elements.calendarRecurringClose.disabled = busy;
    elements.calendarRecurringSave.textContent = busy ? 'Đang lưu…' : 'Lưu lịch cố định';
  }

  async function saveRecurringRule(event) {
    event.preventDefault();
    if (recurringState.saving || !state.memberKey) return;
    const rule = recurringState.editingRule;
    if (rule && rule.user_id !== state.userId) return;
    const weekdays = [...elements.calendarRecurringForm.querySelectorAll('[name="recurringWeekday"]:checked')]
      .map(input => Number(input.value));
    const payload = {
      title: elements.recurringTitle.value.trim(), note: elements.recurringNote.value.trim(),
      category: elements.recurringCategory.value,
      color: elements.recurringColor.value,
      start_time: elements.recurringStartTime.value, end_time: elements.recurringEndTime.value,
      timezone: elements.recurringTimezone.value, weekdays,
      interval_weeks: Number(elements.recurringInterval.value),
      ends_on: elements.recurringTo.value || null,
      reminder_minutes: elements.recurringReminder.value === '' ? null : Number(elements.recurringReminder.value),
    };
    const from = elements.recurringFrom.value;
    if (!payload.title || !weekdays.length || !from || !payload.start_time ||
      !payload.end_time || payload.end_time <= payload.start_time ||
      (payload.ends_on && payload.ends_on < from)) {
      elements.calendarRecurringMessage.textContent = 'Nhập tên, chọn ít nhất một thứ, ngày hợp lệ và giờ kết thúc sau giờ bắt đầu.';
      return;
    }
    setRecurringBusy(true);
    elements.calendarRecurringMessage.textContent = '';
    try {
      const result = rule
        ? await database.rpc('fubao_save_recurring_colored', {
          p_rule_id: rule.id, p_expected_updated_at: rule.updated_at,
          p_from: from, p_changes: payload,
        })
        : await database.from('calendar_recurring_rules').insert({
          ...payload, user_id: state.userId, starts_on: from,
        });
      if (result.error) throw result.error;
      showRecurringList();
      await Promise.all([loadRecurringList(), refreshCalendar()]);
    } catch (error) {
      elements.calendarRecurringMessage.textContent = error.message || 'Không lưu được lịch cố định.';
    } finally { setRecurringBusy(false); }
  }

  async function toggleRecurringRule(rule) {
    if (rule.user_id !== state.userId || recurringState.saving) return;
    const message = rule.enabled
      ? 'Tạm dừng lịch này? Lịch sẽ ẩn khỏi lịch tháng/tuần và ngừng nhắc cho đến khi bật lại.'
      : 'Bật lại lịch cố định này?';
    if (!window.confirm(message)) return;
    setRecurringBusy(true);
    try {
      const { data, error } = await database.from('calendar_recurring_rules')
        .update({ enabled: !rule.enabled, updated_at: new Date().toISOString() })
        .eq('id', rule.id).eq('user_id', state.userId).eq('updated_at', rule.updated_at)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Lịch đã thay đổi. Hãy tải lại danh sách.');
      await Promise.all([loadRecurringList(), refreshCalendar()]);
    } catch (error) { elements.calendarRecurringListMessage.textContent = error.message; }
    finally { setRecurringBusy(false); }
  }

  async function deleteException(ruleId, dateKey) {
    const { error } = await database.from('calendar_recurring_exceptions').delete()
      .eq('rule_id', ruleId).eq('occurrence_date', dateKey).eq('user_id', state.userId);
    if (error) throw error;
  }

  async function restoreFromList(item) {
    if (item.user_id !== state.userId || recurringState.saving) return;
    if (!window.confirm(`Khôi phục lịch ngày ${item.occurrence_date}?`)) return;
    setRecurringBusy(true);
    try {
      await deleteException(item.rule_id, item.occurrence_date);
      await Promise.all([loadRecurringList(), refreshCalendar()]);
    } catch (error) { elements.calendarRecurringListMessage.textContent = error.message; }
    finally { setRecurringBusy(false); }
  }

  async function saveOccurrence(cancelled = false) {
    const item = recurringState.occurrence;
    if (!item || item.user_id !== state.userId || recurringState.saving) return;
    const title = cancelled ? item.title : elements.calendarEventTitle.value.trim();
    const start = cancelled ? shortTime(item.start_time) : elements.calendarEventStartTime.value;
    const end = cancelled ? shortTime(item.end_time) : elements.calendarEventEndTime.value;
    if (!title || !start || !end || end <= start) {
      setFormMessage('Nhập tên và giờ kết thúc sau giờ bắt đầu.', true);
      return;
    }
    const payload = {
      rule_id: item._rule.id, user_id: state.userId,
      occurrence_date: item.event_date, cancelled, title,
      color: cancelled
        ? item.color || 'mint'
        : elements.calendarEventColor.value,
      is_completed: item.is_completed === true,
      start_time: start, end_time: end, timezone: item.timezone,
      note: cancelled ? item.note || '' : elements.calendarEventNote.value.trim(),
      category: cancelled ? item.category : elements.calendarEventCategory.value,
      reminder_minutes: cancelled ? item.reminder_minutes :
        elements.calendarEventReminder.value === '' ? null : Number(elements.calendarEventReminder.value),
      updated_at: new Date().toISOString(),
    };
    recurringState.saving = true;
    setSaving(true);
    try {
      const { error } = await database.from('calendar_recurring_exceptions')
        .upsert(payload, { onConflict: 'rule_id,occurrence_date' });
      if (error) throw error;
      recurringState.saving = false;
      closeEventModal();
      await refreshCalendar();
    } catch (error) { setFormMessage(error.message || 'Không lưu được thay đổi.', true); }
    finally { recurringState.saving = false; setSaving(false); }
  }

  function getDisplayTimezone() {
    if (typeof window.fubaoGetTimezone === "function") {
      return window.fubaoGetTimezone();
    }
    return DEFAULT_TIMEZONE;
  }

  function bindCalendarPageTools() {
    const reload = document.getElementById("calendarReloadPage");
    const top = document.getElementById("calendarScrollTop");
    reload.addEventListener("click", () => window.location.reload());
    top.addEventListener("click", () => window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    }));
  }

  function getTodayKey() {
    const parts = new Intl.DateTimeFormat(
      "en-CA",
      {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: getDisplayTimezone(),
      }
    ).formatToParts(new Date());

    const values = Object.fromEntries(
      parts
        .filter((part) => part.type !== "literal")
        .map((part) => [
          part.type,
          part.value,
        ])
    );

    return `${values.year}-${values.month}-${values.day}`;

  }

  function makeDate(year, monthIndex, day) {
    return new Date(
      Date.UTC(year, monthIndex, day)
    );
  }

  function dateFromKey(dateKey) {
    const [year, month, day] =
      dateKey.split("-").map(Number);

    return makeDate(year, month - 1, day);

  }

  function keyFromDate(date) {
    const year = date.getUTCFullYear();

    const month = String(
      date.getUTCMonth() + 1
    ).padStart(2, "0");

    const day = String(
      date.getUTCDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;

  }

  function addDays(date, numberOfDays) {
    return makeDate(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + numberOfDays
    );
  }

  function startOfWeek(date) {
    const currentDay = date.getUTCDay();

    const mondayOffset =
      currentDay === 0
        ? -6
        : 1 - currentDay;

    return addDays(date, mondayOffset);

  }
})();
