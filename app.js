'use strict';

const OPERATOR_SYMBOLS = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

const MAX_DIGITS = 15;

/**
 * Create a fresh calculator state.
 */
function createCalculatorState() {
  return {
    currentValue: '0',
    previousValue: null,
    operator: null,
    waitingForOperand: false,
    lastOperator: null,
    lastOperand: null,
    expression: '',
    hasError: false,
  };
}

/**
 * Normalize floating-point noise and convert non-finite results to null.
 */
function sanitizeNumber(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  const rounded = Number(value.toPrecision(12));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Format a numeric value into a clean string for state storage.
 */
function numberToString(value) {
  const clean = sanitizeNumber(value);
  if (clean === null) {
    return 'Error';
  }
  if (Math.abs(clean) >= 1e15 || (clean !== 0 && Math.abs(clean) < 1e-9)) {
    return clean.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(clean);
}

/**
 * Format a numeric string with thousand separators for display.
 */
function formatDisplay(raw) {
  if (raw === 'Error' || raw.includes('e')) {
    return raw;
  }
  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const [intPart, decPart] = unsigned.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = isNegative ? '-' : '';
  return decPart !== undefined ? `${sign}${formattedInt}.${decPart}` : `${sign}${formattedInt}`;
}

/**
 * Perform a binary arithmetic calculation. Returns null on error (e.g. divide by zero).
 */
function calculate(left, operator, right) {
  let result;
  switch (operator) {
    case '+':
      result = left + right;
      break;
    case '-':
      result = left - right;
      break;
    case '*':
      result = left * right;
      break;
    case '/':
      if (right === 0) {
        return null;
      }
      result = left / right;
      break;
    default:
      return right;
  }
  return sanitizeNumber(result);
}

function setErrorState() {
  return {
    ...createCalculatorState(),
    currentValue: 'Error',
    hasError: true,
    expression: 'Cannot divide by zero',
  };
}

function inputDigit(state, digit) {
  const base = state.hasError ? createCalculatorState() : state;

  if (base.waitingForOperand) {
    return {
      ...base,
      currentValue: digit,
      waitingForOperand: false,
      expression: base.operator === null ? '' : base.expression,
      lastOperator: base.operator === null ? null : base.lastOperator,
      lastOperand: base.operator === null ? null : base.lastOperand,
    };
  }

  const digitCount = base.currentValue.replace(/[^0-9]/g, '').length;
  if (digitCount >= MAX_DIGITS) {
    return base;
  }

  let nextValue;
  if (base.currentValue === '0') {
    nextValue = digit;
  } else if (base.currentValue === '-0') {
    nextValue = `-${digit}`;
  } else {
    nextValue = `${base.currentValue}${digit}`;
  }

  return {
    ...base,
    currentValue: nextValue,
  };
}

function inputDecimal(state) {
  const base = state.hasError ? createCalculatorState() : state;

  if (base.waitingForOperand) {
    return {
      ...base,
      currentValue: '0.',
      waitingForOperand: false,
      expression: base.operator === null ? '' : base.expression,
    };
  }

  if (base.currentValue.includes('.')) {
    return base;
  }

  return {
    ...base,
    currentValue: `${base.currentValue}.`,
  };
}

function toggleSign(state) {
  if (state.hasError || state.currentValue === '0') {
    return state;
  }

  const nextValue = state.currentValue.startsWith('-')
    ? state.currentValue.slice(1)
    : `-${state.currentValue}`;

  return {
    ...state,
    currentValue: nextValue,
    waitingForOperand: false,
  };
}

function inputPercent(state) {
  if (state.hasError) {
    return state;
  }

  const currentNum = Number(state.currentValue);
  let percentValue;

  if (
    state.previousValue !== null &&
    (state.operator === '+' || state.operator === '-')
  ) {
    percentValue = sanitizeNumber((state.previousValue * currentNum) / 100);
  } else {
    percentValue = sanitizeNumber(currentNum / 100);
  }

  if (percentValue === null) {
    return setErrorState();
  }

  return {
    ...state,
    currentValue: numberToString(percentValue),
    waitingForOperand: false,
  };
}

function chooseOperator(state, nextOperator) {
  if (state.hasError) {
    return state;
  }

  if (state.operator && state.waitingForOperand) {
    return {
      ...state,
      operator: nextOperator,
      expression: `${formatDisplay(numberToString(state.previousValue))} ${OPERATOR_SYMBOLS[nextOperator]}`,
    };
  }

  const inputValue = Number(state.currentValue);

  if (state.previousValue === null || state.operator === null) {
    return {
      ...state,
      previousValue: inputValue,
      operator: nextOperator,
      waitingForOperand: true,
      lastOperator: null,
      lastOperand: null,
      expression: `${formatDisplay(numberToString(inputValue))} ${OPERATOR_SYMBOLS[nextOperator]}`,
    };
  }

  const result = calculate(state.previousValue, state.operator, inputValue);
  if (result === null) {
    return setErrorState();
  }

  const formattedResult = numberToString(result);
  return {
    ...state,
    currentValue: formattedResult,
    previousValue: result,
    operator: nextOperator,
    waitingForOperand: true,
    lastOperator: null,
    lastOperand: null,
    expression: `${formatDisplay(formattedResult)} ${OPERATOR_SYMBOLS[nextOperator]}`,
  };
}

function evaluateEquals(state) {
  if (state.hasError) {
    return state;
  }

  if (state.operator !== null && state.previousValue !== null) {
    const right = Number(state.currentValue);
    const result = calculate(state.previousValue, state.operator, right);
    if (result === null) {
      return setErrorState();
    }

    const leftText = formatDisplay(numberToString(state.previousValue));
    const rightText = formatDisplay(numberToString(right));
    return {
      ...state,
      currentValue: numberToString(result),
      previousValue: null,
      operator: null,
      waitingForOperand: true,
      lastOperator: state.operator,
      lastOperand: right,
      expression: `${leftText} ${OPERATOR_SYMBOLS[state.operator]} ${rightText} =`,
    };
  }

  if (state.lastOperator !== null && state.lastOperand !== null) {
    const left = Number(state.currentValue);
    const result = calculate(left, state.lastOperator, state.lastOperand);
    if (result === null) {
      return setErrorState();
    }

    const leftText = formatDisplay(numberToString(left));
    const rightText = formatDisplay(numberToString(state.lastOperand));
    return {
      ...state,
      currentValue: numberToString(result),
      waitingForOperand: true,
      expression: `${leftText} ${OPERATOR_SYMBOLS[state.lastOperator]} ${rightText} =`,
    };
  }

  return state;
}

function clearEntryOrAll(state) {
  const canClearEntry =
    !state.hasError &&
    !state.waitingForOperand &&
    state.currentValue !== '0' &&
    state.operator !== null;

  if (canClearEntry) {
    return {
      ...state,
      currentValue: '0',
    };
  }

  return createCalculatorState();
}

function backspace(state) {
  if (state.hasError) {
    return createCalculatorState();
  }
  if (state.waitingForOperand) {
    return state;
  }

  const trimmed = state.currentValue.slice(0, -1);
  const nextValue = trimmed === '' || trimmed === '-' ? '0' : trimmed;
  return {
    ...state,
    currentValue: nextValue,
  };
}

/**
 * Initialize DOM bindings when running in a browser.
 */
function initCalculatorUI() {
  const resultEl = document.getElementById('result');
  const expressionEl = document.getElementById('expression');
  const clearBtn = document.getElementById('clear-btn');
  const keypadEl = document.querySelector('.keypad');
  const operatorButtons = Array.from(document.querySelectorAll('[data-operator]'));
  const themeToggle = document.getElementById('theme-toggle');
  const themeIcon = themeToggle ? themeToggle.querySelector('.theme-icon') : null;

  if (!resultEl || !keypadEl) {
    return;
  }

  let state = createCalculatorState();

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    if (themeIcon) {
      themeIcon.innerHTML =
        theme === 'light'
          ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
          : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
    }
    try {
      localStorage.setItem('calculator-theme', theme);
    } catch (_) {
      // Ignore storage errors in restricted environments
    }
  }

  let initialTheme = 'dark';
  try {
    const saved = localStorage.getItem('calculator-theme');
    if (saved === 'light' || saved === 'dark') {
      initialTheme = saved;
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      initialTheme = 'light';
    }
  } catch (_) {
    // Fallback to dark theme
  }
  applyTheme(initialTheme);

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'light' ? 'dark' : 'light');
    });
  }

  function render() {
    const displayText = formatDisplay(state.currentValue);
    resultEl.textContent = displayText;
    expressionEl.textContent = state.expression || '\u00A0';

    resultEl.classList.toggle('is-error', state.hasError);
    resultEl.classList.remove('size-medium', 'size-small');
    if (displayText.length > 13) {
      resultEl.classList.add('size-small');
    } else if (displayText.length > 9) {
      resultEl.classList.add('size-medium');
    }

    const showClearEntry =
      !state.hasError &&
      !state.waitingForOperand &&
      state.currentValue !== '0' &&
      state.operator !== null;
    clearBtn.textContent = showClearEntry ? 'C' : 'AC';
    clearBtn.setAttribute('aria-label', showClearEntry ? 'Clear entry' : 'All Clear');

    operatorButtons.forEach((btn) => {
      const isSelected = state.waitingForOperand && state.operator === btn.dataset.operator;
      btn.classList.toggle('is-active', isSelected);
    });
  }

  function flashButton(selector) {
    const btn = document.querySelector(selector);
    if (!btn) return;
    btn.classList.add('is-pressed');
    window.setTimeout(() => btn.classList.remove('is-pressed'), 100);
  }

  keypadEl.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;

    const { digit, operator, action } = btn.dataset;

    if (digit !== undefined) {
      state = inputDigit(state, digit);
    } else if (operator !== undefined) {
      state = chooseOperator(state, operator);
    } else if (action === 'decimal') {
      state = inputDecimal(state);
    } else if (action === 'toggle-sign') {
      state = toggleSign(state);
    } else if (action === 'percent') {
      state = inputPercent(state);
    } else if (action === 'equals') {
      state = evaluateEquals(state);
    } else if (action === 'backspace') {
      state = backspace(state);
    } else if (action === 'clear') {
      state = clearEntryOrAll(state);
    }

    render();
  });

  document.addEventListener('keydown', (event) => {
    const { key } = event;

    if (/^[0-9]$/.test(key)) {
      event.preventDefault();
      state = inputDigit(state, key);
      flashButton(`[data-digit="${key}"]`);
    } else if (key === '.') {
      event.preventDefault();
      state = inputDecimal(state);
      flashButton('[data-action="decimal"]');
    } else if (key === '+' || key === '-' || key === '*' || key === '/') {
      event.preventDefault();
      state = chooseOperator(state, key);
      flashButton(`[data-operator="${key}"]`);
    } else if (key === '%') {
      event.preventDefault();
      state = inputPercent(state);
      flashButton('[data-action="percent"]');
    } else if (key === 'Enter' || key === '=') {
      event.preventDefault();
      state = evaluateEquals(state);
      flashButton('[data-action="equals"]');
    } else if (key === 'Escape' || key === 'Delete') {
      event.preventDefault();
      state = clearEntryOrAll(state);
      flashButton('[data-action="clear"]');
    } else if (key === 'Backspace') {
      event.preventDefault();
      state = backspace(state);
      flashButton('[data-action="backspace"]');
    } else {
      return;
    }

    render();
  });

  render();
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', initCalculatorUI);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    createCalculatorState,
    inputDigit,
    inputDecimal,
    toggleSign,
    inputPercent,
    chooseOperator,
    evaluateEquals,
    clearEntryOrAll,
    backspace,
    formatDisplay,
    calculate,
  };
}
