/**
 * Main Application Controller for PIC16F84A Simulator
 */

document.addEventListener('DOMContentLoaded', () => {
    // 1. Initialize Simulator & Compiler
    const compiler = new CCompiler();
    const pic = new PIC16F84A();

    let editor = null;
    let libraryEditor = null;
    let selectedLibProgram = null;
    let activeLineHandle = null;
    let errorGutterMarkers = [];
    const breakpoints = new Set(); // Set of 1-based line numbers

    // 2. Initialize CodeMirror Editor
    const editorTextarea = document.getElementById('codeEditorArea');

    if (typeof CodeMirror !== 'undefined') {
        // Register enhanced PIC C syntax mode with highlighted hardware registers and delays
        if (CodeMirror.resolveMode) {
            try {
                const baseCMode = CodeMirror.resolveMode('text/x-csrc');
                const picBuiltins = [
                    'TRISA', 'TRISB', 'PORTA', 'PORTB', 'PORTAbits', 'PORTBbits',
                    'STATUS', 'OPTION_REG', 'INTCON',
                    'RA0', 'RA1', 'RA2', 'RA3', 'RA4',
                    'RB0', 'RB1', 'RB2', 'RB3', 'RB4', 'RB5', 'RB6', 'RB7',
                    'TL1', 'TL2', 'TL3', 'TL4', 'TL5',
                    '__delay_ms', '__delay_us', '_XTAL_FREQ'
                ];
                const extendedBuiltin = Object.assign({}, baseCMode.builtin || {});
                picBuiltins.forEach(w => { extendedBuiltin[w] = true; });

                CodeMirror.defineMIME('text/x-pic-c', Object.assign({}, baseCMode, {
                    builtin: extendedBuiltin
                }));
            } catch (e) {
                console.warn('PIC C syntax mode registration fallback:', e);
            }
        }

        editor = CodeMirror.fromTextArea(editorTextarea, {
            mode: (CodeMirror.mimeModes && CodeMirror.mimeModes['text/x-pic-c']) ? 'text/x-pic-c' : 'text/x-csrc',
            theme: 'vscode-dark',
            lineNumbers: true,
            styleActiveLine: true,
            matchBrackets: true,
            autoCloseBrackets: true,
            indentUnit: 4,
            tabSize: 4,
            indentWithTabs: false,
            gutters: ['CodeMirror-linenumbers', 'breakpoints', 'error-gutter'],
            extraKeys: {
                'F10': () => {
                    if (pic.isRunning && !pic.isPaused) {
                        handlePause();
                    } else {
                        handleStep();
                    }
                },
                'Tab': (cm) => cm.replaceSelection('    ', 'end')
            }
        });

        // Set initial code from template.c
        editor.setValue(TEMPLATE_C);

        // Click gutter for breakpoints
        editor.on('gutterClick', (cm, lineIndex, gutter) => {
            const lineNum = lineIndex + 1;
            if (gutter === 'CodeMirror-linenumbers' || gutter === 'breakpoints') {
                const info = cm.lineInfo(lineIndex);
                if (info.gutterMarkers && info.gutterMarkers['breakpoints']) {
                    cm.setGutterMarker(lineIndex, 'breakpoints', null);
                    breakpoints.delete(lineNum);
                } else {
                    const marker = document.createElement('div');
                    marker.className = 'breakpoint-marker';
                    marker.innerHTML = '●';
                    marker.title = `Bod prerušenia (riadok ${lineNum})`;
                    cm.setGutterMarker(lineIndex, 'breakpoints', marker);
                    breakpoints.add(lineNum);
                }
            }
        });

        // Clear error markers on edit
        editor.on('change', () => {
            clearErrors();
        });
    } else {
        // Fallback if CodeMirror fails to load
        editorTextarea.value = TEMPLATE_C;
        editor = {
            getValue: () => editorTextarea.value,
            setValue: (val) => { editorTextarea.value = val; },
            getSelection: () => '',
            replaceSelection: (val) => { editorTextarea.value += val; },
            setCursor: () => {},
            focus: () => editorTextarea.focus()
        };
    }

    // 3. UI Elements
    const btnRun = document.getElementById('btnRun');
    const btnStep = document.getElementById('btnStep');
    const btnMclrReset = document.getElementById('btnMclrReset');

    const statusPill = document.getElementById('statusPill');
    const statusText = document.getElementById('statusText');
    const speedSelector = document.getElementById('speedSelector');
    const ledColorPicker = document.getElementById('ledColorPicker');
    const exampleSelector = document.getElementById('exampleSelector');

    const btnResetTemplate = document.getElementById('btnResetTemplate');
    const btnInsertCommands = document.getElementById('btnInsertCommands');
    const btnCopyCode = document.getElementById('btnCopyCode');
    const btnDownloadCode = document.getElementById('btnDownloadCode');

    const buttonLogicSelect = document.getElementById('buttonLogicSelect');
    const buttonModeSelect = document.getElementById('buttonModeSelect');

    const compilerLogsList = document.getElementById('compilerLogsList');
    const errorCountBadge = document.getElementById('errorCountBadge');

    // Board Output Module Elements (LEDs vs 7-Segment Display)
    const btnModeLeds = document.getElementById('btnModeLeds');
    const btnMode7Seg = document.getElementById('btnMode7Seg');
    const pcbLedsModule = document.getElementById('pcbLedsModule');
    const pcb7SegModule = document.getElementById('pcb7SegModule');
    const hardwarePaneTitle = document.getElementById('hardwarePaneTitle');
    const ledColorGroup = document.getElementById('ledColorGroup');

    // 4. Activity Rail Buttons & Modals
    const railBtnBoard = document.getElementById('railBtnBoard');
    const railBtnEditor = document.getElementById('railBtnEditor');
    const railBtnSettings = document.getElementById('railBtnSettings');
    const railBtnLibrary = document.getElementById('railBtnLibrary');
    const mainLayout = document.querySelector('.main-layout');
    const hardwarePane = document.querySelector('.hardware-pane');
    const editorPane = document.querySelector('.editor-pane');
    const helpModal = document.getElementById('helpModal');
    const btnCloseHelpModal = document.getElementById('btnCloseHelpModal');
    const btnDismissHelpModal = document.getElementById('btnDismissHelpModal');

    const libraryModal = document.getElementById('libraryModal');
    const btnCloseLibraryModal = document.getElementById('btnCloseLibraryModal');
    const btnDismissLibraryModal = document.getElementById('btnDismissLibraryModal');
    const librarySearchInput = document.getElementById('librarySearchInput');
    const libraryItemsList = document.getElementById('libraryItemsList');
    const libDetailTitle = document.getElementById('libDetailTitle');
    const libDetailDesc = document.getElementById('libDetailDesc');
    const libDetailBadge = document.getElementById('libDetailBadge');
    const btnLoadLibCode = document.getElementById('btnLoadLibCode');
    const btnCopyLibCode = document.getElementById('btnCopyLibCode');
    const btnCopyLibCodeText = document.getElementById('btnCopyLibCodeText');
    const libraryCodeViewerContainer = document.getElementById('libraryCodeViewerContainer');

    // 5. Setup Speed Configuration
    function applySpeedSetting() {
        const val = speedSelector.value;
        if (val.startsWith('step-')) {
            const ms = parseInt(val.replace('step-', ''), 10);
            pic.stepDelayMs = ms;
            pic.speedMultiplier = 1.0;
        } else {
            pic.stepDelayMs = 0;
            pic.speedMultiplier = parseFloat(val);
        }
    }
    speedSelector.addEventListener('change', applySpeedSetting);
    applySpeedSetting();

    // 6. LED Color Changing (Tactile Swatches)
    function setLedColor(col) {
        const root = document.documentElement;
        if (col === 'yellow') {
            root.style.setProperty('--led-yellow-on', '#fbbf24');
            root.style.setProperty('--led-yellow-off', '#5a4b10');
            root.style.setProperty('--led-yellow-glow', 'rgba(251, 191, 36, 0.7)');
        } else if (col === 'red') {
            root.style.setProperty('--led-yellow-on', '#ef4444');
            root.style.setProperty('--led-yellow-off', '#5f1212');
            root.style.setProperty('--led-yellow-glow', 'rgba(239, 68, 68, 0.7)');
        } else if (col === 'green') {
            root.style.setProperty('--led-yellow-on', '#22c55e');
            root.style.setProperty('--led-yellow-off', '#052e16');
            root.style.setProperty('--led-yellow-glow', 'rgba(34, 197, 94, 0.7)');
        } else if (col === 'blue') {
            root.style.setProperty('--led-yellow-on', '#38bdf8');
            root.style.setProperty('--led-yellow-off', '#0c4a6e');
            root.style.setProperty('--led-yellow-glow', 'rgba(56, 189, 248, 0.7)');
        }

        document.querySelectorAll('.color-swatch-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-color') === col);
        });

        if (ledColorPicker) ledColorPicker.value = col;
        localStorage.setItem('prm_led_color', col);
    }

    if (ledColorPicker) {
        ledColorPicker.addEventListener('change', (e) => setLedColor(e.target.value));
    }

    document.querySelectorAll('.color-swatch-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const col = btn.getAttribute('data-color');
            if (col) setLedColor(col);
        });
    });

    const savedLedColor = localStorage.getItem('prm_led_color') || 'yellow';
    setLedColor(savedLedColor);

    // 6b. Output Module Mode Switcher (8 LEDs vs 7-Segment Display)
    function setOutputModuleMode(mode) {
        if (mode === '7seg') {
            if (pcbLedsModule) pcbLedsModule.style.display = 'none';
            if (pcb7SegModule) pcb7SegModule.style.display = 'flex';
            if (btnModeLeds) btnModeLeds.classList.remove('active');
            if (btnMode7Seg) btnMode7Seg.classList.add('active');
            if (hardwarePaneTitle) hardwarePaneTitle.textContent = 'Vývojová doska (7-Segment)';
            if (ledColorGroup) ledColorGroup.style.display = 'none';
            localStorage.setItem('prm_output_mode', '7seg');
        } else {
            if (pcbLedsModule) pcbLedsModule.style.display = 'flex';
            if (pcb7SegModule) pcb7SegModule.style.display = 'none';
            if (btnModeLeds) btnModeLeds.classList.add('active');
            if (btnMode7Seg) btnMode7Seg.classList.remove('active');
            if (hardwarePaneTitle) hardwarePaneTitle.textContent = 'Vývojová doska s ledkami';
            if (ledColorGroup) ledColorGroup.style.display = 'inline-flex';
            localStorage.setItem('prm_output_mode', 'leds');
        }
        if (pic && typeof pic.onStateChange === 'function' && typeof pic.getState === 'function') {
            pic.onStateChange(pic.getState());
        }
    }

    if (btnModeLeds) {
        btnModeLeds.addEventListener('click', () => setOutputModuleMode('leds'));
    }
    if (btnMode7Seg) {
        btnMode7Seg.addEventListener('click', () => setOutputModuleMode('7seg'));
    }

    // Default to '7seg' as requested by the user, or respect saved user preference
    const savedOutputMode = localStorage.getItem('prm_output_mode') || '7seg';
    setOutputModuleMode(savedOutputMode);

    // 7. Theme & Code Editor Appearance Management
    const themeSelector = document.getElementById('themeSelector');
    const modalThemeSelector = document.getElementById('modalThemeSelector');
    const modalEditorThemeSelector = document.getElementById('modalEditorThemeSelector');
    const modalFontSizeSelector = document.getElementById('modalFontSizeSelector');

    function getSystemTheme() {
        return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    }

    function applyTheme(choice, save = true) {
        let activeTheme = choice;
        if (choice === 'system') {
            activeTheme = getSystemTheme();
        }

        document.documentElement.setAttribute('data-theme', activeTheme);
        document.documentElement.setAttribute('data-theme-choice', choice);

        if (save) {
            localStorage.setItem('prm_theme', choice);
        }

        if (themeSelector) themeSelector.value = choice;
        if (modalThemeSelector) modalThemeSelector.value = choice;

        // Re-evaluate editor theme if set to 'auto'
        const currentEditorTheme = localStorage.getItem('prm_editor_theme') || 'auto';
        applyEditorTheme(currentEditorTheme, false);

        if (typeof editor !== 'undefined' && editor && editor.refresh) {
            editor.refresh();
        }
    }

    const themeLabels = {
        'auto': 'Automaticky (prispôsobuje sa pozadiu)',
        'vscode-dark': 'VS Code Tmavý (Moderný & Prehľadný)',
        'monokai': 'Monokai Pro (Vysoký kontrast)',
        'one-dark': 'One Dark Pro (Elegantný)',
        'dracula': 'Dracula (Fialovo-tmavý)',
        'github-dark': 'GitHub Tmavý',
        'solarized-dark': 'Solarized Tmavý (Šetrný k očiam)',
        'vscode-light': 'VS Code Svetlý (Čistý & Prehľadný)',
        'github-light': 'GitHub Svetlý (Klasický)'
    };

    function updateThemePreview(choice, resolvedTheme) {
        // Update active theme card
        const themeCards = document.querySelectorAll('.theme-card');
        themeCards.forEach(card => {
            if (card.getAttribute('data-theme-id') === choice) {
                card.classList.add('active');
            } else {
                card.classList.remove('active');
            }
        });

        // Update live syntax preview box classes
        const previewBox = document.getElementById('themePreviewBox');
        if (previewBox) {
            previewBox.className = previewBox.className.replace(/\bcm-s-[a-zA-Z0-9_-]+\b/g, '').trim();
            previewBox.classList.add(`cm-s-${resolvedTheme}`);
        }

        // Update preview label
        const previewLabel = document.getElementById('themePreviewLabel');
        if (previewLabel) {
            previewLabel.textContent = themeLabels[choice] || resolvedTheme;
        }
    }

    function applyEditorTheme(choice, save = true) {
        let resolvedTheme = choice;
        if (choice === 'auto') {
            const currentAppTheme = document.documentElement.getAttribute('data-theme') || 'light';
            resolvedTheme = (currentAppTheme === 'dark') ? 'vscode-dark' : 'vscode-light';
        }

        if (typeof editor !== 'undefined' && editor && editor.setOption) {
            editor.setOption('theme', resolvedTheme);
            editor.refresh();
        }

        if (typeof libraryEditor !== 'undefined' && libraryEditor && libraryEditor.setOption) {
            libraryEditor.setOption('theme', resolvedTheme);
            libraryEditor.refresh();
        }

        if (modalEditorThemeSelector) {
            modalEditorThemeSelector.value = choice;
        }

        updateThemePreview(choice, resolvedTheme);

        if (save) {
            localStorage.setItem('prm_editor_theme', choice);
        }
    }

    function applyEditorFontSize(size, save = true) {
        const parsed = parseFloat(size) || 13.5;
        const cmEl = document.querySelector('.CodeMirror');
        if (cmEl) {
            cmEl.style.fontSize = parsed + 'px';
        }
        if (typeof editor !== 'undefined' && editor && editor.refresh) {
            editor.refresh();
        }
        if (modalFontSizeSelector) {
            modalFontSizeSelector.value = String(parsed);
        }
        if (save) {
            localStorage.setItem('prm_editor_fontsize', String(parsed));
        }
    }

    // Load initial themes & font size from localStorage
    const savedTheme = localStorage.getItem('prm_theme') || 'light';
    applyTheme(savedTheme, false);

    const savedEditorTheme = localStorage.getItem('prm_editor_theme') || 'auto';
    applyEditorTheme(savedEditorTheme, false);

    const savedFontSize = localStorage.getItem('prm_editor_fontsize') || '13.5';
    applyEditorFontSize(savedFontSize, false);

    if (themeSelector) {
        themeSelector.addEventListener('change', (e) => {
            applyTheme(e.target.value);
        });
    }

    if (modalThemeSelector) {
        modalThemeSelector.addEventListener('change', (e) => {
            applyTheme(e.target.value);
        });
    }

    if (modalEditorThemeSelector) {
        modalEditorThemeSelector.addEventListener('change', (e) => {
            applyEditorTheme(e.target.value);
        });
    }

    if (modalFontSizeSelector) {
        modalFontSizeSelector.addEventListener('change', (e) => {
            applyEditorFontSize(e.target.value);
        });
    }

    // Theme Card Gallery Click Listeners
    const themeCards = document.querySelectorAll('.theme-card');
    themeCards.forEach(card => {
        card.addEventListener('click', () => {
            const themeId = card.getAttribute('data-theme-id');
            if (themeId) {
                applyEditorTheme(themeId, true);
            }
        });
    });

    // Listen for OS system theme changes when user chooses 'system'
    if (window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
            const currentChoice = localStorage.getItem('prm_theme') || 'light';
            if (currentChoice === 'system') {
                applyTheme('system', false);
            }
        });
    }

    // 7. Compiler & Error Handling
    function clearErrors() {
        if (editor && editor.clearGutter) {
            editor.clearGutter('error-gutter');
            for (let i = 0; i < editor.lineCount(); i++) {
                editor.removeLineClass(i, 'background', 'cm-error-line');
            }
        }
        errorGutterMarkers = [];
        errorCountBadge.textContent = '0';
        errorCountBadge.classList.remove('error');
    }

    function addCompilerLog(msg, type = 'info', line = null) {
        const item = document.createElement('div');
        item.className = `console-log-item ${type}`;

        const icon = type === 'error' ? '❌' : (type === 'success' ? '✅' : 'ℹ️');
        item.innerHTML = `<span>${icon}</span><span>${msg}</span>`;

        if (line && editor) {
            item.title = `Klikni pre skok na riadok ${line}`;
            item.addEventListener('click', () => {
                editor.setCursor({ line: line - 1, ch: 0 });
                editor.focus();
            });
        }

        compilerLogsList.appendChild(item);
        compilerLogsList.scrollTop = compilerLogsList.scrollHeight;
    }

    function markErrorInEditor(err) {
        if (!editor || !err.line) return;
        const lineIdx = Math.max(0, err.line - 1);

        // Marker in gutter (Red ❌)
        const marker = document.createElement('div');
        marker.className = 'error-gutter-marker';
        marker.innerHTML = '❌';
        marker.title = `Riadok ${err.line}: ${err.message}`;

        marker.addEventListener('click', () => {
            editor.setCursor({ line: lineIdx, ch: 0 });
            editor.focus();
        });

        editor.setGutterMarker(lineIdx, 'error-gutter', marker);
        editor.addLineClass(lineIdx, 'background', 'cm-error-line');
        errorGutterMarkers.push(lineIdx);
    }

    function switchBottomTab(tabId) {
        document.querySelectorAll('.panel-tab').forEach(t => {
            t.classList.toggle('active', t.getAttribute('data-tab') === tabId);
        });
        document.querySelectorAll('.tab-pane').forEach(p => {
            p.classList.toggle('active', p.id === tabId);
        });
    }

    // 8. Compile Code
    function compileProgram() {
        clearErrors();
        compilerLogsList.innerHTML = '';

        const code = editor.getValue();
        const customLibEl = document.getElementById('customLibraryText');
        const customLib = customLibEl ? customLibEl.value.trim() : '';
        const fullSource = customLib ? `${customLib}\n\n${code}` : code;

        addCompilerLog('🔨 Spúšťam kompiláciu programu (Microchip XC8 C syntax)...', 'info');

        const result = compiler.compile(fullSource);

        if (!result.success || result.errors.length > 0) {
            statusPill.className = 'status-pill error';
            statusText.textContent = `Chyba (${result.errors.length})`;
            errorCountBadge.textContent = result.errors.length;
            errorCountBadge.classList.add('error');

            for (const err of result.errors) {
                markErrorInEditor(err);
                addCompilerLog(`Riadok ${err.line}, stĺpec ${err.column}: ${err.message}`, 'error', err.line);
            }

            switchBottomTab('tabConsole');
            return null;
        }

        addCompilerLog('✅ Kompilácia úspešná (0 chýb). Program je pripravený.', 'success');
        errorCountBadge.textContent = '0';
        errorCountBadge.classList.remove('error');
        return result.ast;
    }

    // 9. Simulation Controls (Run, Pause, Step, Stop)
    async function handleRun() {
        if (pic.isRunning) {
            if (pic.isPaused) {
                pic.resume();
                updateRunStateUI();
            }
            return;
        }

        const ast = compileProgram();
        if (!ast) return;

        applySpeedSetting();
        updateRunStateUI(true);

        try {
            await pic.runAST(ast, breakpoints);
        } catch (err) {
            console.error(err);
        } finally {
            updateRunStateUI(false);
        }
    }

    function handlePause() {
        if (pic.isRunning) {
            if (pic.isPaused) {
                pic.resume();
            } else {
                pic.pause();
            }
            updateRunStateUI();
        }
    }

    async function handleStep() {
        if (!pic.isRunning) {
            const ast = compileProgram();
            if (!ast) return;

            applySpeedSetting();
            updateRunStateUI(true);

            // Run AST in background starting in paused/stepping mode
            pic.runAST(ast, breakpoints, true).finally(() => {
                updateRunStateUI(false);
            });
            return;
        }

        if (pic.isPaused) {
            pic.step();
        } else {
            pic.pause();
        }
    }

    function handleStop() {
        pic.stop();
        clearActiveExecLine();
        pic.reset();
        updateRunStateUI(false);
        addCompilerLog('⏹ Simulácia zastavená a resetovaná.', 'info');
    }

    let autoScrollEnabled = false;
    const chkAutoScroll = document.getElementById('chkAutoScroll');
    if (chkAutoScroll) {
        chkAutoScroll.addEventListener('change', (e) => {
            autoScrollEnabled = e.target.checked;
        });
    }

    function clearActiveExecLine() {
        if (editor && activeLineHandle !== null) {
            editor.removeLineClass(activeLineHandle, 'background', 'cm-active-exec-line');
            activeLineHandle = null;
        }
    }

    // Zistí, či je daný riadok kódu už viditeľný v okne editora
    function isLineVisibleInEditor(lineIdx) {
        if (!editor) return true;
        try {
            const scrollInfo = editor.getScrollInfo();
            const lineTop = editor.heightAtLine(lineIdx, 'local');
            const lineHeight = editor.defaultTextHeight ? editor.defaultTextHeight() : 20;
            const lineBottom = lineTop + lineHeight;
            // Riadok je viditeľný ak je medzi horným a dolným okrajom viditeľnej časti
            return lineTop >= scrollInfo.top && lineBottom <= (scrollInfo.top + scrollInfo.clientHeight);
        } catch (e) {
            return false;
        }
    }

    function highlightExecutingLine(lineNum, forceScroll = false) {
        if (!editor) return;

        // Keď program beží v plnej rýchlosti a sledovanie riadku je vypnuté:
        // NEPOSÚVAJ editor a neber používateľovi kontrolu nad posuvníkom!
        if (!forceScroll && !pic.isPaused && !pic.isStepping && !autoScrollEnabled) {
            clearActiveExecLine();
            return;
        }

        if (!lineNum) return;
        clearActiveExecLine();
        const lineIdx = lineNum - 1;
        if (lineIdx >= 0 && lineIdx < editor.lineCount()) {
            activeLineHandle = lineIdx;
            editor.addLineClass(lineIdx, 'background', 'cm-active-exec-line');

            // Posúvanie na riadok:
            // Ak je riadok UŽ viditeľný na obrazovke, VÔBEC NESKROLUJ (aby to neťahalo stránku ani editor dole)!
            const lineVisible = isLineVisibleInEditor(lineIdx);
            if (forceScroll || (autoScrollEnabled && !lineVisible)) {
                editor.scrollIntoView({ line: lineIdx, ch: 0 }, 40);
            }
        }
    }

    let lastUIState = null;
    function updateRunStateUI(running) {
        const isRunning = running !== undefined ? running : pic.isRunning;
        const currentState = !isRunning ? 'stopped' : (pic.isPaused ? 'paused' : 'running');

        // Trigger morph animation if state changed
        if (lastUIState !== currentState && btnRun && btnStep) {
            lastUIState = currentState;
            btnRun.classList.remove('morph-anim');
            btnStep.classList.remove('morph-anim');
            void btnRun.offsetWidth; // trigger reflow
            btnRun.classList.add('morph-anim');
            btnStep.classList.add('morph-anim');
        }

        if (!isRunning) {
            // STOPPED STATE
            btnRun.className = 'btn btn-success btn-toggle-state';
            btnRun.innerHTML = '<span class="btn-icon">▶</span> <span class="btn-text">Spustiť</span>';
            btnRun.title = 'Spustiť program';
            btnRun.disabled = false;

            btnStep.className = 'btn btn-outline btn-toggle-state';
            btnStep.innerHTML = '<span class="btn-icon">⏭</span> <span class="btn-text">Krok</span>';
            btnStep.title = 'Vykonať jeden krok / príkaz (Kláves F10)';
            btnStep.disabled = false;

            statusPill.className = 'status-pill';
            statusText.textContent = 'Pripravený';
        } else if (pic.isPaused) {
            // PAUSED STATE
            btnRun.className = 'btn btn-danger btn-toggle-state';
            btnRun.innerHTML = '<span class="btn-icon">⏹</span> <span class="btn-text">Zastaviť</span>';
            btnRun.title = 'Zastaviť simuláciu a resetovať';
            btnRun.disabled = false;

            btnStep.className = 'btn btn-primary btn-toggle-state';
            btnStep.innerHTML = '<span class="btn-icon">⏭</span> <span class="btn-text">Krok</span>';
            btnStep.title = 'Vykonať ďalší krok (Kláves F10)';
            btnStep.disabled = false;

            statusPill.className = 'status-pill paused';
            statusText.textContent = 'Pozastavené (Krok)';
            if (pic.currentLine) highlightExecutingLine(pic.currentLine, true);
        } else {
            // RUNNING STATE
            btnRun.className = 'btn btn-danger btn-toggle-state';
            btnRun.innerHTML = '<span class="btn-icon">⏹</span> <span class="btn-text">Zastaviť</span>';
            btnRun.title = 'Zastaviť simuláciu a resetovať registre';
            btnRun.disabled = false;

            btnStep.className = 'btn btn-warning btn-toggle-state';
            btnStep.innerHTML = '<span class="btn-icon">⏸</span> <span class="btn-text">Pozastaviť</span>';
            btnStep.title = 'Pozastaviť beh programu';
            btnStep.disabled = false;

            statusPill.className = 'status-pill running';
            statusText.textContent = 'Program beží...';
        }
    }

    // 10. Connect Simulator Callbacks
    pic.onLineChange = (line) => {
        // Počas plynulého behu sa scrollbar neblokuje, aby sa dalo voľne scrollovať k tlačidlám
        const isPausedOrStepping = pic.isPaused || pic.isStepping;
        highlightExecutingLine(line, isPausedOrStepping);
    };

    pic.onConsoleLog = (msg) => {
        addCompilerLog(msg, 'info');
    };

    pic.onExecutionEnd = () => {
        clearActiveExecLine();
        updateRunStateUI(false);
    };

    pic.onStateChange = (state) => {
        // Update 8 LED elements
        const portb = state.registers.PORTB;
        const trisb = state.registers.TRISB;

        for (let i = 0; i < 8; i++) {
            const ledEl = document.getElementById(`led_${i}`);
            const valEl = document.getElementById(`ledval_${i}`);
            const pinEl = document.getElementById(`pin_RB${i}`);

            const isOutput = ((trisb >> i) & 1) === 0;
            const bit = (portb >> i) & 1;
            const isLit = isOutput && (bit === 1);

            if (ledEl) ledEl.classList.toggle('lit', isLit);
            if (valEl) {
                valEl.textContent = bit;
                valEl.classList.toggle('lit', isLit);
            }
            if (pinEl) pinEl.classList.toggle('high', bit === 1);
        }

        // Update PORTB Summary Values
        document.getElementById('portbHex').textContent = '0x' + portb.toString(16).padStart(2, '0').toUpperCase();
        document.getElementById('portbBin').textContent = portb.toString(2).padStart(8, '0');
        const decEl = document.getElementById('portbDec');
        if (decEl) decEl.textContent = portb.toString();

        // Update 7-Segment Display Segments & Indicators (RB0=A, RB1=B, RB2=C, RB3=D, RB4=E, RB5=F, RB6=G, RB7=DP)
        // Spoločná anóda (Common Anode / CA): 0 = svetlo (svieti), 1 = tma (zhasnuté)
        const segKeys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'];
        for (let i = 0; i < 8; i++) {
            const key = segKeys[i];
            const isOutput = ((trisb >> i) & 1) === 0;
            const bit = (portb >> i) & 1;
            const isLit = isOutput && (bit === 0);
            const segEl = document.getElementById(`seg_${key}`);
            const segInd = document.getElementById(`segind_${key}`);
            const segChip = document.getElementById(`chip_${key}`);
            if (segEl) segEl.classList.toggle('lit', isLit);
            if (segInd) segInd.classList.toggle('lit', isLit);
            if (segChip) segChip.classList.toggle('lit', isLit);
        }

        // Update PORTB 7-Segment Summary Values
        const hex7Seg = document.getElementById('portbHex7Seg');
        if (hex7Seg) hex7Seg.textContent = '0x' + portb.toString(16).padStart(2, '0').toUpperCase();
        const bin7Seg = document.getElementById('portbBin7Seg');
        if (bin7Seg) bin7Seg.textContent = portb.toString(2).padStart(8, '0');

        // Update Button State Indicators
        const btnKeys = ['TL1', 'TL2', 'TL3', 'TL4', 'TL5'];
        for (let i = 0; i < 5; i++) {
            const name = btnKeys[i];
            const isPressed = state.buttons[name];
            const pinInd = document.getElementById(`pin_RA${i}`);
            const raBit = (state.registers.PORTA >> i) & 1;

            if (pinInd) pinInd.classList.toggle('high', raBit === 1);

            document.querySelectorAll(`[data-button="${name}"]`).forEach(btnEl => {
                if (buttonModeSelect && buttonModeSelect.value === 'toggle') {
                    btnEl.classList.toggle('latched', isPressed);
                } else {
                    btnEl.classList.toggle('active-pressed', isPressed);
                }
            });
        }

        // Update Live Register Tab
        renderRegistersTable(state);
    };

    function renderRegistersTable(state) {
        document.getElementById('valTRISA').textContent = '0x' + state.registers.TRISA.toString(16).padStart(2, '0').toUpperCase();
        document.getElementById('valTRISB').textContent = '0x' + state.registers.TRISB.toString(16).padStart(2, '0').toUpperCase();
        document.getElementById('valPORTA').textContent = '0x' + state.registers.PORTA.toString(16).padStart(2, '0').toUpperCase();
        document.getElementById('valPORTB').textContent = '0x' + state.registers.PORTB.toString(16).padStart(2, '0').toUpperCase();

        const buildBits = (containerId, val, numBits) => {
            const cont = document.getElementById(containerId);
            if (!cont) return;
            cont.innerHTML = '';
            for (let b = numBits - 1; b >= 0; b--) {
                const bitVal = (val >> b) & 1;
                const box = document.createElement('div');
                box.className = 'bit-box';
                box.innerHTML = `<span class="bit-idx">${b}</span><span class="bit-val ${bitVal ? 'high' : ''}">${bitVal}</span>`;
                cont.appendChild(box);
            }
        };

        buildBits('bitsTRISA', state.registers.TRISA, 5);
        buildBits('bitsTRISB', state.registers.TRISB, 8);
        buildBits('bitsPORTA', state.registers.PORTA, 5);
        buildBits('bitsPORTB', state.registers.PORTB, 8);
    }

    // 11. Button Hardware Events (TL1 - TL5)
    // Všetky tlačidlá sú vypnuté (0), pri stlačení a držaní sú stlačené (1)
    const pressedButtons = new Set();

    function setBtnState(btnName, pressed) {
        if (pressed) {
            pressedButtons.add(btnName);
            pic.setButtonState(btnName, true);
            document.querySelectorAll(`[data-button="${btnName}"]`).forEach(b => b.classList.add('active-pressed'));
        } else {
            pressedButtons.delete(btnName);
            pic.setButtonState(btnName, false);
            document.querySelectorAll(`[data-button="${btnName}"]`).forEach(b => b.classList.remove('active-pressed'));
        }
    }

    document.querySelectorAll('[data-button]').forEach(el => {
        const btnName = el.getAttribute('data-button');

        el.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            setBtnState(btnName, true);
            try { el.setPointerCapture(e.pointerId); } catch (_) {}
        });

        el.addEventListener('pointerup', (e) => {
            e.preventDefault();
            setBtnState(btnName, false);
            try { el.releasePointerCapture(e.pointerId); } catch (_) {}
        });

        el.addEventListener('pointercancel', (e) => {
            e.preventDefault();
            setBtnState(btnName, false);
            try { el.releasePointerCapture(e.pointerId); } catch (_) {}
        });
    });

    window.addEventListener('pointerup', () => {
        if (pressedButtons.size > 0) {
            pressedButtons.forEach(btnName => setBtnState(btnName, false));
        }
    });

    // Keyboard Shortcuts (1, 2, 3, 4, 5 for TL1..TL5)
    window.addEventListener('keydown', (e) => {
        // Only if not focused on code editor or textarea
        if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;

        if (e.key === 'F10') {
            e.preventDefault();
            handleStep();
            return;
        }

        const keyMap = { '1': 'TL1', '2': 'TL2', '3': 'TL3', '4': 'TL4', '5': 'TL5' };
        if (keyMap[e.key]) {
            setBtnState(keyMap[e.key], true);
        }
    });

    window.addEventListener('keyup', (e) => {
        if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
        const keyMap = { '1': 'TL1', '2': 'TL2', '3': 'TL3', '4': 'TL4', '5': 'TL5' };
        if (keyMap[e.key]) {
            setBtnState(keyMap[e.key], false);
        }
    });

    if (buttonLogicSelect) {
        buttonLogicSelect.addEventListener('change', (e) => {
            pic.setButtonLogic(e.target.value);
        });
    }

    btnMclrReset.addEventListener('click', () => {
        handleStop();
        addCompilerLog('🔄 Hardware MCLR Reset aktivovaný.', 'info');
    });

    // 12. Connect Toolbar Buttons (Dynamic 2-Button Toggle Control)
    btnRun.addEventListener('click', () => {
        if (pic.isRunning) {
            handleStop();
        } else {
            handleRun();
        }
    });

    btnStep.addEventListener('click', () => {
        if (pic.isRunning && !pic.isPaused) {
            handlePause();
        } else {
            handleStep();
        }
    });

    // Clicking status pill when paused resumes execution
    if (statusPill) {
        statusPill.style.cursor = 'pointer';
        statusPill.addEventListener('click', () => {
            if (pic.isRunning && pic.isPaused) {
                pic.resume();
                updateRunStateUI();
            }
        });
    }

    // Clear Console Logs
    const btnClearConsole = document.getElementById('btnClearConsole');
    if (btnClearConsole) {
        btnClearConsole.addEventListener('click', () => {
            compilerLogsList.innerHTML = `
                <div class="console-log-item info">
                    <span>ℹ️</span>
                    <span>Konzola bola vyčistená.</span>
                </div>
            `;
            errorCountBadge.textContent = '0';
            errorCountBadge.classList.remove('error');
        });
    }

    // Cursor position indicator (Ln X, Col Y)
    const cursorPosIndicator = document.getElementById('cursorPosIndicator');
    if (editor && cursorPosIndicator) {
        editor.on('cursorActivity', () => {
            const cur = editor.getCursor();
            cursorPosIndicator.textContent = `Ln ${cur.line + 1}, Col ${cur.ch + 1}`;
        });
    }

    // Activity Rail Tab & View Switching (Mobile & Tablet Responsive)
    function setMobileView(view) {
        if (!mainLayout) return;
        if (view === 'board') {
            mainLayout.classList.remove('mobile-view-editor');
            mainLayout.classList.add('mobile-view-board');
            if (railBtnBoard) railBtnBoard.classList.add('active');
            if (railBtnEditor) railBtnEditor.classList.remove('active');
            if (hardwarePane) hardwarePane.scrollTop = 0;
        } else {
            mainLayout.classList.remove('mobile-view-board');
            mainLayout.classList.add('mobile-view-editor');
            if (railBtnEditor) railBtnEditor.classList.add('active');
            if (railBtnBoard) railBtnBoard.classList.remove('active');
            if (editor) {
                setTimeout(() => editor.refresh(), 20);
            }
        }
    }

    if (railBtnBoard) {
        railBtnBoard.addEventListener('click', () => {
            setMobileView('board');
            if (railBtnLibrary) railBtnLibrary.classList.remove('active');
            if (helpModal) helpModal.classList.remove('open');
            if (libraryModal) libraryModal.classList.remove('open');
            if (window.innerWidth > 900 && hardwarePane) {
                hardwarePane.scrollIntoView({ behavior: 'smooth' });
            }
        });
    }

    if (railBtnEditor) {
        railBtnEditor.addEventListener('click', () => {
            setMobileView('editor');
            if (railBtnLibrary) railBtnLibrary.classList.remove('active');
            if (helpModal) helpModal.classList.remove('open');
            if (libraryModal) libraryModal.classList.remove('open');
            if (editor) {
                editor.focus();
                setTimeout(() => editor.refresh(), 20);
            }
        });
    }

    const btnHeaderLibrary = document.getElementById('btnHeaderLibrary');
    const btnHeaderSettings = document.getElementById('btnHeaderSettings');

    if (btnHeaderLibrary) {
        btnHeaderLibrary.addEventListener('click', () => {
            if (helpModal) helpModal.classList.remove('open');
            openLibraryModal();
        });
    }

    if (btnHeaderSettings) {
        btnHeaderSettings.addEventListener('click', () => {
            if (libraryModal) libraryModal.classList.remove('open');
            if (helpModal) helpModal.classList.add('open');
        });
    }

    // Modern Settings Tabs switching
    const settingsTabBtns = document.querySelectorAll('.settings-tab-btn');
    const settingsTabContents = {
        tabLook: document.getElementById('secTabLook'),
        tabKeys: document.getElementById('secTabKeys'),
        // tabPinout removed
    };

    settingsTabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            settingsTabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const target = btn.getAttribute('data-stab');
            Object.keys(settingsTabContents).forEach(key => {
                if (settingsTabContents[key]) {
                    settingsTabContents[key].style.display = (key === target) ? 'block' : 'none';
                }
            });
        });
    });

    if (railBtnSettings) {
        railBtnSettings.addEventListener('click', () => {
            if (libraryModal) libraryModal.classList.remove('open');
            if (railBtnLibrary) railBtnLibrary.classList.remove('active');
            helpModal.classList.add('open');
        });
    }

    function closeHelpModal() {
        if (helpModal) helpModal.classList.remove('open');
        if (mainLayout && mainLayout.classList.contains('mobile-view-board')) {
            if (railBtnBoard) railBtnBoard.classList.add('active');
            if (railBtnEditor) railBtnEditor.classList.remove('active');
        } else {
            if (railBtnEditor) railBtnEditor.classList.add('active');
            if (railBtnBoard) railBtnBoard.classList.remove('active');
        }
    }

    if (btnCloseHelpModal) btnCloseHelpModal.addEventListener('click', closeHelpModal);
    if (btnDismissHelpModal) btnDismissHelpModal.addEventListener('click', closeHelpModal);
    if (helpModal) {
        helpModal.addEventListener('click', (e) => {
            if (e.target === helpModal) closeHelpModal();
        });
    }

    window.addEventListener('resize', () => {
        if (window.innerWidth > 900) {
            if (railBtnBoard) railBtnBoard.classList.remove('active');
            if (railBtnEditor && (!railBtnLibrary || !railBtnLibrary.classList.contains('active'))) {
                railBtnEditor.classList.add('active');
            }
        }
        if (editor) editor.refresh();
        if (typeof libraryEditor !== 'undefined' && libraryEditor) libraryEditor.refresh();
    });

    // 12b. Program & Function Library Modal Logic
    if (!selectedLibProgram && typeof PIC_PROGRAM_LIBRARY !== 'undefined' && PIC_PROGRAM_LIBRARY.length > 0) {
        selectedLibProgram = PIC_PROGRAM_LIBRARY[0];
    }

    function getOrInitLibraryEditor() {
        if (!libraryCodeViewerContainer) return null;
        if (!libraryEditor && typeof CodeMirror !== 'undefined') {
            const currentAppTheme = document.documentElement.getAttribute('data-theme') || 'light';
            const savedEditorTheme = localStorage.getItem('prm_editor_theme') || 'auto';
            let resolved = savedEditorTheme;
            if (savedEditorTheme === 'auto') {
                resolved = (currentAppTheme === 'dark') ? 'vscode-dark' : 'vscode-light';
            }
            libraryEditor = CodeMirror(libraryCodeViewerContainer, {
                mode: (CodeMirror.mimeModes && CodeMirror.mimeModes['text/x-pic-c']) ? 'text/x-pic-c' : 'text/x-csrc',
                theme: resolved,
                lineNumbers: true,
                readOnly: true,
                indentUnit: 4,
                tabSize: 4
            });
        }
        return libraryEditor;
    }

    function getProgramIconSvg(id) {
        switch(id) {
            case 'svetelny_had':
                return {
                    chipClass: 'chip-green',
                    svg: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3C4.8 3 3 4.8 3 7s1.8 4 4 4h10c2.2 0 4 1.8 4 4s-1.8 4-4 4H4"/><polyline points="8 20 4 20 4 16"/><circle cx="7" cy="7" r="1.2" fill="currentColor"/></svg>`
                };
            case 'kocka':
                return {
                    chipClass: 'chip-blue',
                    svg: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>`
                };
            case 'kocka_hb_db':
                return {
                    chipClass: 'chip-purple',
                    svg: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="2" y="2" width="14" height="14" rx="2.5"/><circle cx="6" cy="6" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><path d="M16 8h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2v-4"/></svg>`
                };
            case 'reset':
                return {
                    chipClass: 'chip-amber',
                    svg: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`
                };
            default:
                return {
                    chipClass: 'chip-blue',
                    svg: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`
                };
        }
    }

    function renderLibraryItems(filterText = '') {
        if (!libraryItemsList || typeof PIC_PROGRAM_LIBRARY === 'undefined') return;
        libraryItemsList.innerHTML = '';
        const search = filterText.toLowerCase().trim();

        const filtered = PIC_PROGRAM_LIBRARY.filter(p => {
            if (!search) return true;
            return p.name.toLowerCase().includes(search) ||
                   p.desc.toLowerCase().includes(search) ||
                   (p.category && p.category.toLowerCase().includes(search)) ||
                   (p.tag && p.tag.toLowerCase().includes(search));
        });

        if (filtered.length === 0) {
            libraryItemsList.innerHTML = `
                <div style="padding: 24px 12px; text-align: center; color: var(--text-secondary); font-size: 12px;">
                    Nenašli sa žiadne programy zodpovedajúce hľadaniu.
                </div>
            `;
            return;
        }

        filtered.forEach(p => {
            const itemCard = document.createElement('div');
            itemCard.className = `lib-item-card ${selectedLibProgram && selectedLibProgram.id === p.id ? 'active' : ''}`;
            itemCard.setAttribute('data-id', p.id);
            const iconInfo = getProgramIconSvg(p.id);
            const tagBadge = (p.tag || p.id || 'XC8').toUpperCase();

            itemCard.innerHTML = `
                <div class="lib-item-title-row">
                    <div class="lib-item-title-left">
                        <span class="lib-icon-chip ${iconInfo.chipClass}">${iconInfo.svg}</span>
                        <span class="lib-item-name-text" title="${p.name}">${p.name}</span>
                    </div>
                    <span class="lib-item-tag">${tagBadge}</span>
                </div>
                <div class="lib-item-desc">${p.desc}</div>
            `;

            itemCard.addEventListener('click', () => {
                selectLibraryProgram(p);
            });

            libraryItemsList.appendChild(itemCard);
        });
    }

    function selectLibraryProgram(p) {
        selectedLibProgram = p;

        if (libraryItemsList) {
            const cards = libraryItemsList.querySelectorAll('.lib-item-card');
            cards.forEach(card => {
                if (card.getAttribute('data-id') === p.id) {
                    card.classList.add('active');
                } else {
                    card.classList.remove('active');
                }
            });
        }

        if (libDetailTitle) libDetailTitle.textContent = p.name;
        if (libDetailDesc) libDetailDesc.textContent = p.desc;
        if (libDetailBadge) libDetailBadge.textContent = (p.tag || 'XC8').toUpperCase();

        const ed = getOrInitLibraryEditor();
        if (ed) {
            ed.setValue(p.code);
            setTimeout(() => ed.refresh(), 20);
        }
    }

    function openLibraryModal() {
        if (!libraryModal) return;
        libraryModal.classList.add('open');
        if (railBtnLibrary) railBtnLibrary.classList.add('active');
        if (railBtnEditor) railBtnEditor.classList.remove('active');

        renderLibraryItems(librarySearchInput ? librarySearchInput.value : '');

        if (!selectedLibProgram && typeof PIC_PROGRAM_LIBRARY !== 'undefined' && PIC_PROGRAM_LIBRARY.length > 0) {
            selectedLibProgram = PIC_PROGRAM_LIBRARY[0];
        }

        if (selectedLibProgram) {
            selectLibraryProgram(selectedLibProgram);
        }

        const ed = getOrInitLibraryEditor();
        setTimeout(() => {
            if (ed) ed.refresh();
        }, 50);
    }

    function closeLibraryModal() {
        if (!libraryModal) return;
        libraryModal.classList.remove('open');
        if (railBtnLibrary) railBtnLibrary.classList.remove('active');
        if (mainLayout && mainLayout.classList.contains('mobile-view-board')) {
            if (railBtnBoard) railBtnBoard.classList.add('active');
            if (railBtnEditor) railBtnEditor.classList.remove('active');
        } else {
            if (railBtnEditor) railBtnEditor.classList.add('active');
            if (railBtnBoard) railBtnBoard.classList.remove('active');
        }
    }

    if (railBtnLibrary) {
        railBtnLibrary.addEventListener('click', () => {
            if (helpModal) helpModal.classList.remove('open');
            openLibraryModal();
        });
    }

    if (btnCloseLibraryModal) {
        btnCloseLibraryModal.addEventListener('click', closeLibraryModal);
    }

    if (btnDismissLibraryModal) {
        btnDismissLibraryModal.addEventListener('click', closeLibraryModal);
    }

    if (libraryModal) {
        libraryModal.addEventListener('click', (e) => {
            if (e.target === libraryModal) closeLibraryModal();
        });
    }

    if (librarySearchInput) {
        librarySearchInput.addEventListener('input', (e) => {
            renderLibraryItems(e.target.value);
        });
    }

    if (btnLoadLibCode) {
        btnLoadLibCode.addEventListener('click', () => {
            if (selectedLibProgram && editor) {
                editor.setValue(selectedLibProgram.code);
                clearErrors();
                closeLibraryModal();
                setMobileView('editor');
                editor.focus();
                setTimeout(() => editor.refresh(), 20);
                addCompilerLog(`Program "${selectedLibProgram.name}" bol úspešne nahraný do editora.`, 'success');
            }
        });
    }

    if (btnCopyLibCode) {
        btnCopyLibCode.addEventListener('click', () => {
            if (selectedLibProgram) {
                navigator.clipboard.writeText(selectedLibProgram.code).then(() => {
                    const originalText = btnCopyLibCodeText ? btnCopyLibCodeText.textContent : 'Kopírovať';
                    if (btnCopyLibCodeText) btnCopyLibCodeText.textContent = 'Skopírované! ✓';
                    setTimeout(() => {
                        if (btnCopyLibCodeText) btnCopyLibCodeText.textContent = originalText;
                    }, 1800);
                });
            }
        });
    }

    // Escape closes open modals
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (libraryModal && libraryModal.classList.contains('open')) {
                closeLibraryModal();
            }
            if (helpModal && helpModal.classList.contains('open')) {
                helpModal.classList.remove('open');
            }
        }
    });

    // 13. Preset & Template Actions
    if (btnResetTemplate) {
        btnResetTemplate.addEventListener('click', () => {
            if (confirm('Naozaj chceš obnoviť kód na pôvodný template.c? Všetky neuložené zmeny sa prepíšu.')) {
                editor.setValue(TEMPLATE_C);
                clearErrors();
                if (exampleSelector) exampleSelector.value = 'template';
            }
        });
    }

    if (btnInsertCommands) {
        btnInsertCommands.addEventListener('click', () => {
            if (confirm('Chceš vložiť program zo súboru commandy.c s definíciami tlačidiel a TRIS registrov?')) {
                editor.setValue(COMMANDY_C);
                clearErrors();
                if (exampleSelector) exampleSelector.value = 'commandy';
            }
        });
    }

    if (exampleSelector) {
        exampleSelector.addEventListener('change', (e) => {
            const id = e.target.value;
            const found = EXAMPLES.find(ex => ex.id === id);
            if (found) {
                editor.setValue(found.code);
                clearErrors();
                addCompilerLog(`Načítaný príklad: ${found.title}`, 'info');
            }
        });
    }

    if (btnCopyCode) {
        btnCopyCode.addEventListener('click', () => {
            navigator.clipboard.writeText(editor.getValue()).then(() => {
                const originalText = btnCopyCode.textContent;
                btnCopyCode.textContent = '✓ Skopírované!';
                setTimeout(() => { btnCopyCode.textContent = originalText; }, 1500);
            });
        });
    }

    if (btnDownloadCode) {
        btnDownloadCode.addEventListener('click', () => {
            const code = editor.getValue();
            const blob = new Blob([code], { type: 'text/x-csrc' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'main.c';
            a.click();
            URL.revokeObjectURL(a.href);
        });
    }

    // 14. Bottom Tabs Switching
    document.querySelectorAll('.panel-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            const target = tab.getAttribute('data-tab');
            switchBottomTab(target);
        });
    });

    // 15. Render Library Tab from library.js (if library container exists)
    const libraryContainer = document.getElementById('libraryContainer');
    if (libraryContainer && typeof PIC_LIBRARY !== 'undefined') {
        PIC_LIBRARY.forEach(cat => {
            const catDiv = document.createElement('div');
            catDiv.className = 'lib-category-block';
            catDiv.innerHTML = `
                <div class="lib-category-title">${cat.category}</div>
                <div style="font-size: 11px; color: var(--text-secondary); margin-bottom: 8px;">${cat.description}</div>
            `;

            cat.items.forEach(item => {
                const card = document.createElement('div');
                card.className = 'lib-item-card';
                card.innerHTML = `
                    <div class="lib-item-info">
                        <span class="lib-item-name">${item.name}</span>
                        <span class="lib-item-desc">${item.desc}</span>
                        <div><code class="lib-item-code">${escapeHtml(item.code.replace(/\n/g, ' '))}</code></div>
                    </div>
                    <button class="btn btn-outline btn-sm btn-insert-snippet" title="Vložiť do kódu na pozíciu kurzora">
                        + Vložiť
                    </button>
                `;

                const insertBtn = card.querySelector('.btn-insert-snippet');
                insertBtn.addEventListener('click', () => {
                    if (editor) {
                        editor.replaceSelection(item.code + '\n');
                        editor.focus();
                    }
                });

                catDiv.appendChild(card);
            });

            libraryContainer.appendChild(catDiv);
        });
    }

    function escapeHtml(text) {
        const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
        return text.replace(/[&<>"']/g, m => map[m]);
    }

    // Ochrana: samotná webová stránka sa nikdy nesmie scrollovať
    window.addEventListener('scroll', () => {
        if (window.scrollY !== 0 || window.scrollX !== 0) {
            window.scrollTo(0, 0);
        }
    });

    // Initial hardware state notification
    pic.notifyState();
});

    // Copy button handler for Základné commandy
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn-copy-cmd');
        if (!btn) return;
        const code = btn.getAttribute('data-code');
        if (!code) return;
        navigator.clipboard.writeText(code).then(() => {
            const originalText = btn.innerHTML;
            btn.classList.add('copied');
            btn.innerHTML = '<span>✓ Skopírované</span>';
            setTimeout(() => {
                btn.classList.remove('copied');
                btn.innerHTML = originalText;
            }, 1500);
        }).catch(err => {
            console.error('Copy failed:', err);
        });
    });
