class MagGenApp {
    constructor() {
        this.currentPage = 1;
        this.pages = new Map();
        this.selectedPanel = null;
        this.clipboard = null;
        this.zoomLevel = 1;
        this.gridSize = 20;
        this.nextPanelId = 1;
        
        // History for Undo/Redo
        this.history = [];
        this.historyIndex = -1;
        this.maxHistory = 50;
        this.isUndoing = false;
        
        this.init();
    }

    init() {
        // Safe initialization
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.setup());
        } else {
            this.setup();
        }
    }

    setup() {
        this.setupEventListeners();
        this.createInitialPage();
        this.setupGridSize();
        this.saveState(); // Initial state
    }

    setupEventListeners() {
        // Header buttons
        document.getElementById('addPageBtn').addEventListener('click', () => this.addPage());
        document.getElementById('aiAssistBtn').addEventListener('click', () => this.openAIModal());
        document.getElementById('saveBtn').addEventListener('click', () => this.saveProject());
        document.getElementById('loadBtn').addEventListener('click', () => this.loadProject());
        document.getElementById('exportBtn').addEventListener('click', () => this.openExportModal());
        document.getElementById('previewBtn').addEventListener('click', () => this.togglePreview());
        
        document.getElementById('undoBtn').addEventListener('click', () => this.undo());
        document.getElementById('redoBtn').addEventListener('click', () => this.redo());

        // Tool buttons
        document.querySelectorAll('.tool-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const type = e.currentTarget.dataset.type;
                this.addPanel(type);
            });
        });

        // Template selector
        document.getElementById('templateSelect').addEventListener('change', (e) => {
            this.applyTemplate(e.target.value);
        });

        // Background controls
        document.getElementById('bgColor').addEventListener('change', (e) => {
            this.setBackground('color', e.target.value);
        });

        document.getElementById('bgImage').addEventListener('change', (e) => {
            if (e.target.files[0]) {
                this.setBackground('image', e.target.files[0]);
            }
        });

        // Grid size
        document.getElementById('gridSize').addEventListener('input', (e) => {
            this.setGridSize(parseInt(e.target.value));
        });

        // Canvas controls
        document.getElementById('zoomIn').addEventListener('click', () => this.zoom(1.2));
        document.getElementById('zoomOut').addEventListener('click', () => this.zoom(0.8));
        document.getElementById('resetZoom').addEventListener('click', () => this.resetZoom());

        // Modal controls
        this.setupModalControls();

        // Canvas interactions
        this.setupCanvasInteractions();

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.handleKeyboard(e));

        // Context menu
        this.setupContextMenu();
    }

    setupGridSize() {
        const gridSizeInput = document.getElementById('gridSize');
        const gridSize = parseInt(gridSizeInput.value);
        this.setGridSize(gridSize);
    }

    setupModalControls() {
        // AI Modal
        const aiModal = document.getElementById('aiModal');
        const aiAssistBtn = document.getElementById('aiAssistBtn');
        const aiCloseBtn = aiModal.querySelector('.modal-close');
        
        aiCloseBtn.addEventListener('click', () => this.closeModal('aiModal'));
        
        document.querySelectorAll('.ai-option').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = e.currentTarget.dataset.action;
                this.handleAIAction(action);
            });
        });

        document.getElementById('aiGenerate').addEventListener('click', () => {
            this.generateAIContent();
        });

        // Export Modal
        const exportModal = document.getElementById('exportModal');
        const exportCloseBtn = exportModal.querySelector('.modal-close');
        
        exportCloseBtn.addEventListener('click', () => this.closeModal('exportModal'));
        
        document.querySelectorAll('[data-export]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const type = e.currentTarget.dataset.export;
                this.exportProject(type);
            });
        });

        // Close modals on outside click
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.closeModal(modal.id);
                }
            });
        });
    }

    setupCanvasInteractions() {
        const canvas = document.getElementById('canvas');
        
        // Panel selection and movement
        canvas.addEventListener('mousedown', (e) => this.handleCanvasMouseDown(e));
        canvas.addEventListener('mousemove', (e) => this.handleCanvasMouseMove(e));
        canvas.addEventListener('mouseup', (e) => this.handleCanvasMouseUp(e));
        
        // Prevent default drag behavior
        canvas.addEventListener('dragstart', (e) => e.preventDefault());
    }

    setupContextMenu() {
        document.addEventListener('contextmenu', (e) => {
            if (e.target.closest('.content-panel')) {
                e.preventDefault();
                this.showContextMenu(e.pageX, e.pageY);
            }
        });

        document.addEventListener('click', () => {
            this.hideContextMenu();
        });

        document.querySelectorAll('.context-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const action = e.currentTarget.dataset.action;
                this.handleContextAction(action);
                this.hideContextMenu();
            });
        });
    }

    createInitialPage() {
        this.pages.set(1, {
            id: 1,
            panels: new Map(),
            background: '#ffffff',
            template: 'blank'
        });
    }

    addPage() {
        this.saveState();
        const newPageId = (this.pages.size > 0 ? Math.max(...this.pages.keys()) : 0) + 1;
        this.pages.set(newPageId, {
            id: newPageId,
            panels: new Map(),
            background: '#ffffff',
            template: 'blank'
        });

        this.createPageTab(newPageId);
        this.switchToPage(newPageId);
    }

    createPageTab(pageId) {
        const tabsContainer = document.querySelector('.page-tabs');
        const addButton = tabsContainer.querySelector('.add-page-tab');
        
        const tab = document.createElement('div');
        tab.className = 'page-tab';
        tab.dataset.page = pageId;
        tab.innerHTML = `
            <span>Page ${pageId}</span>
            <button class="tab-close">&times;</button>
        `;

        tab.addEventListener('click', (e) => {
            if (!e.target.classList.contains('tab-close')) {
                this.switchToPage(pageId);
            }
        });

        tab.querySelector('.tab-close').addEventListener('click', (e) => {
            e.stopPropagation();
            this.deletePage(pageId);
        });

        tabsContainer.insertBefore(tab, addButton);
    }

    switchToPage(pageId) {
        // Update active tab
        document.querySelectorAll('.page-tab').forEach(tab => {
            tab.classList.toggle('active', parseInt(tab.dataset.page) === pageId);
        });

        // Update canvas
        this.currentPage = pageId;
        this.renderCurrentPage();
    }

    deletePage(pageId) {
        if (this.pages.size <= 1) return; // Don't delete the last page

        this.pages.delete(pageId);
        document.querySelector(`.page-tab[data-page="${pageId}"]`).remove();

        if (this.currentPage === pageId) {
            const firstPageId = Math.min(...this.pages.keys());
            this.switchToPage(firstPageId);
        }
    }

    renderCurrentPage() {
        const canvas = document.getElementById('canvas');
        const page = this.pages.get(this.currentPage);
        
        // Clear canvas
        canvas.innerHTML = '<div class="grid-overlay"></div>';
        canvas.style.background = page.background;
        canvas.className = `canvas template-${page.template}`;

        // Render panels
        page.panels.forEach(panel => {
            this.renderPanel(panel);
        });

        this.updateLayersList();
    }

    addPanel(type, x = 100, y = 100, width = 200, height = 150) {
        const panel = {
            id: this.nextPanelId++,
            type,
            x,
            y,
            width,
            height,
            zIndex: this.getNextZIndex(),
            content: this.getDefaultContent(type),
            style: {
                background: type === 'text' || type === 'mixed' ? '#ffffff' : 'transparent',
                borderWidth: 0,
                borderColor: '#dddddd',
                borderRadius: 0,
                opacity: 1,
                boxShadow: 'none',
                filter: 'none'
            }
        };

        const currentPage = this.pages.get(this.currentPage);
        currentPage.panels.set(panel.id, panel);

        this.renderPanel(panel);
        this.selectPanel(panel.id);
        this.updateLayersList();
    }

    getDefaultContent(type) {
        switch (type) {
            case 'text':
                return { 
                    text: 'Click to edit text...', 
                    font: 'Inter', 
                    size: 16, 
                    color: '#374151',
                    align: 'left',
                    bold: false,
                    italic: false,
                    lineHeight: 1.5
                };
            case 'image':
                return { src: null, alt: '', fit: 'cover' };
            case 'video':
                return { src: null, controls: true, autoplay: false };
            case 'mixed':
                return { text: 'Mixed content panel', image: null, layout: 'overlay' };
            default:
                return {};
        }
    }

    renderPanel(panel) {
        const canvas = document.getElementById('canvas');
        const panelElement = document.createElement('div');
        
        panelElement.className = 'content-panel';
        panelElement.dataset.panelId = panel.id;
        
        // Initial Styles
        this.applyPanelStyles(panelElement, panel);

        // Add content based on type
        const contentElement = this.createPanelContent(panel);
        panelElement.appendChild(contentElement);
        
        // Apply filters to image content if needed
        if (panel.type === 'image' && panel.style.filter) {
            const img = contentElement.querySelector('img');
            if (img) img.style.filter = panel.style.filter;
        }

        // Add resize handles
        this.addResizeHandles(panelElement);

        canvas.appendChild(panelElement);
    }

    applyPanelStyles(element, panel) {
        element.style.left = `${panel.x}px`;
        element.style.top = `${panel.y}px`;
        element.style.width = `${panel.width}px`;
        element.style.height = `${panel.height}px`;
        element.style.zIndex = panel.zIndex;
        
        element.style.background = panel.style.background || 'transparent';
        element.style.border = `${panel.style.borderWidth || 0}px solid ${panel.style.borderColor || '#ddd'}`;
        element.style.borderRadius = `${panel.style.borderRadius || 0}px`;
        element.style.opacity = panel.style.opacity !== undefined ? panel.style.opacity : 1;
        element.style.boxShadow = panel.style.boxShadow || 'none';
    }

    createPanelContent(panel) {
        const content = document.createElement('div');
        content.className = 'panel-content';

        switch (panel.type) {
            case 'text':
                content.innerHTML = `<div class="text-content" contenteditable="true" style="
                    text-align: ${panel.content.align || 'left'};
                    font-weight: ${panel.content.bold ? 'bold' : 'normal'};
                    font-style: ${panel.content.italic ? 'italic' : 'normal'};
                    line-height: ${panel.content.lineHeight || 1.5};
                    font-family: ${panel.content.font || 'Inter'};
                    font-size: ${panel.content.size || 16}px;
                    color: ${panel.content.color || '#374151'};
                ">${panel.content.text}</div>`;
                
                const textEl = content.querySelector('.text-content');
                
                // Prevent drag propagation from text content to allow selection
                textEl.addEventListener('mousedown', (e) => e.stopPropagation());
                
                textEl.addEventListener('blur', (e) => {
                    const newText = e.target.innerHTML;
                    if (panel.content.text !== newText) {
                        this.saveState();
                        panel.content.text = newText;
                    }
                });
                break;

            case 'image':
                if (panel.content.src) {
                    content.innerHTML = `<img src="${panel.content.src}" alt="${panel.content.alt}" class="image-content">`;
                } else {
                    content.innerHTML = `
                        <div class="image-placeholder" style="display: flex; align-items: center; justify-content: center; height: 100%; background: #f3f4f6; border: 2px dashed #d1d5db; cursor: pointer;">
                            <div style="text-align: center; color: #6b7280;">
                                <i class="fas fa-image" style="font-size: 2rem; margin-bottom: 0.5rem;"></i>
                                <p>Click to add image</p>
                            </div>
                        </div>
                    `;
                    content.addEventListener('click', () => this.selectImage(panel.id));
                }
                break;

            case 'video':
                if (panel.content.src) {
                    content.innerHTML = `<video src="${panel.content.src}" class="video-content" ${panel.content.controls ? 'controls' : ''}></video>`;
                } else {
                    content.innerHTML = `
                        <div class="video-placeholder" style="display: flex; align-items: center; justify-content: center; height: 100%; background: #f3f4f6; border: 2px dashed #d1d5db; cursor: pointer;">
                            <div style="text-align: center; color: #6b7280;">
                                <i class="fas fa-play" style="font-size: 2rem; margin-bottom: 0.5rem;"></i>
                                <p>Click to add video</p>
                            </div>
                        </div>
                    `;
                    content.addEventListener('click', () => this.selectVideo(panel.id));
                }
                break;

            case 'mixed':
                content.className = 'mixed-content';
                content.innerHTML = `
                    <div style="padding: 1rem;">
                        <div contenteditable="true">${panel.content.text}</div>
                        ${panel.content.image ? `<img src="${panel.content.image}" style="width: 100%; margin-top: 1rem;">` : ''}
                    </div>
                `;
                break;
        }

        return content;
    }

    addResizeHandles(panelElement) {
        const handles = ['nw', 'ne', 'sw', 'se', 'n', 's', 'w', 'e'];
        
        handles.forEach(handle => {
            const handleElement = document.createElement('div');
            handleElement.className = `resize-handle ${handle}`;
            handleElement.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                this.startResize(e, panelElement, handle);
            });
            panelElement.appendChild(handleElement);
        });
    }

    selectPanel(panelId) {
        // Deselect all panels
        document.querySelectorAll('.content-panel').forEach(panel => {
            panel.classList.remove('selected');
        });

        // Select the specified panel
        const panelElement = document.querySelector(`[data-panel-id="${panelId}"]`);
        if (panelElement) {
            panelElement.classList.add('selected');
            this.selectedPanel = panelId;
            this.updatePropertiesPanel();
        } else {
            this.selectedPanel = null;
            this.updatePropertiesPanel();
        }
    }

    updatePropertiesPanel() {
        const propertiesContent = document.getElementById('propertiesContent');
        
        if (!this.selectedPanel) {
            propertiesContent.innerHTML = '<p class="no-selection">Select a panel to edit properties</p>';
            return;
        }

        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (!panel) {
            this.selectedPanel = null;
            propertiesContent.innerHTML = '<p class="no-selection">Select a panel to edit properties</p>';
            return;
        }

        // Helper to safely get nested properties
        const s = panel.style || {};

        propertiesContent.innerHTML = `
            <div class="property-group">
                <h4>Position & Size</h4>
                <div class="property-row">
                    <label>X:</label>
                    <input type="number" id="panelX" value="${panel.x}" min="0">
                </div>
                <div class="property-row">
                    <label>Y:</label>
                    <input type="number" id="panelY" value="${panel.y}" min="0">
                </div>
                <div class="property-row">
                    <label>Width:</label>
                    <input type="number" id="panelWidth" value="${panel.width}" min="10">
                </div>
                <div class="property-row">
                    <label>Height:</label>
                    <input type="number" id="panelHeight" value="${panel.height}" min="10">
                </div>
            </div>
            
            <div class="property-group">
                <h4>Content</h4>
                ${this.getContentProperties(panel)}
            </div>
            
            <div class="property-group">
                <h4>Appearance</h4>
                <div class="property-row">
                    <label>Background:</label>
                    <div style="display:flex; gap: 5px;">
                        <input type="color" id="panelBg" value="${s.background && s.background.startsWith('#') ? s.background : '#ffffff'}">
                        <button class="btn-small" onclick="app.setTransparentBg()">Clear</button>
                    </div>
                </div>
                <div class="property-row">
                    <label>Border Width:</label>
                    <input type="range" id="panelBorder" min="0" max="20" value="${s.borderWidth || 0}">
                </div>
                <div class="property-row">
                    <label>Border Color:</label>
                    <input type="color" id="panelBorderColor" value="${s.borderColor || '#dddddd'}">
                </div>
                <div class="property-row">
                    <label>Border Radius:</label>
                    <input type="range" id="panelRadius" min="0" max="100" value="${s.borderRadius || 0}">
                </div>
                <div class="property-row">
                    <label>Opacity:</label>
                    <input type="range" id="panelOpacity" min="0" max="100" value="${(s.opacity !== undefined ? s.opacity : 1) * 100}">
                </div>
                <div class="property-row">
                    <label>Shadow:</label>
                    <select id="panelShadow">
                        <option value="none" ${s.boxShadow === 'none' ? 'selected' : ''}>None</option>
                        <option value="0 2px 4px rgba(0,0,0,0.1)" ${s.boxShadow === '0 2px 4px rgba(0,0,0,0.1)' ? 'selected' : ''}>Light</option>
                        <option value="0 4px 6px rgba(0,0,0,0.2)" ${s.boxShadow === '0 4px 6px rgba(0,0,0,0.2)' ? 'selected' : ''}>Medium</option>
                        <option value="0 10px 15px rgba(0,0,0,0.3)" ${s.boxShadow === '0 10px 15px rgba(0,0,0,0.3)' ? 'selected' : ''}>Heavy</option>
                        <option value="5px 5px 0px rgba(0,0,0,1)" ${s.boxShadow === '5px 5px 0px rgba(0,0,0,1)' ? 'selected' : ''}>Retro</option>
                    </select>
                </div>
            </div>

            ${panel.type === 'image' ? `
            <div class="property-group">
                <h4>Image Filters</h4>
                <div class="property-row">
                    <label>Filter:</label>
                    <select id="imageFilter">
                        <option value="none" ${s.filter === 'none' ? 'selected' : ''}>None</option>
                        <option value="grayscale(100%)" ${s.filter === 'grayscale(100%)' ? 'selected' : ''}>Grayscale</option>
                        <option value="sepia(100%)" ${s.filter === 'sepia(100%)' ? 'selected' : ''}>Sepia</option>
                        <option value="contrast(150%)" ${s.filter === 'contrast(150%)' ? 'selected' : ''}>High Contrast</option>
                        <option value="brightness(120%)" ${s.filter === 'brightness(120%)' ? 'selected' : ''}>Bright</option>
                        <option value="blur(2px)" ${s.filter === 'blur(2px)' ? 'selected' : ''}>Blur</option>
                        <option value="hue-rotate(90deg)" ${s.filter === 'hue-rotate(90deg)' ? 'selected' : ''}>Hue Shift</option>
                    </select>
                </div>
            </div>
            ` : ''}
        `;

        this.setupPropertyListeners();
    }

    getContentProperties(panel) {
        switch (panel.type) {
            case 'text':
                return `
                    <div class="property-toolbar">
                        <button class="toolbar-btn ${panel.content.bold ? 'active' : ''}" onclick="app.toggleTextStyle('bold')" title="Bold"><i class="fas fa-bold"></i></button>
                        <button class="toolbar-btn ${panel.content.italic ? 'active' : ''}" onclick="app.toggleTextStyle('italic')" title="Italic"><i class="fas fa-italic"></i></button>
                        <div class="divider-vertical"></div>
                        <button class="toolbar-btn ${panel.content.align === 'left' ? 'active' : ''}" onclick="app.setTextAlign('left')" title="Left"><i class="fas fa-align-left"></i></button>
                        <button class="toolbar-btn ${panel.content.align === 'center' ? 'active' : ''}" onclick="app.setTextAlign('center')" title="Center"><i class="fas fa-align-center"></i></button>
                        <button class="toolbar-btn ${panel.content.align === 'right' ? 'active' : ''}" onclick="app.setTextAlign('right')" title="Right"><i class="fas fa-align-right"></i></button>
                    </div>
                    <div class="property-row">
                        <label>Font Size:</label>
                        <input type="range" id="fontSize" min="8" max="72" value="${panel.content.size}">
                    </div>
                    <div class="property-row">
                        <label>Font:</label>
                        <select id="fontFamily">
                            <option value="Inter" ${panel.content.font === 'Inter' ? 'selected' : ''}>Inter</option>
                            <option value="Playfair Display" ${panel.content.font === 'Playfair Display' ? 'selected' : ''}>Playfair Display</option>
                            <option value="Creepster" ${panel.content.font === 'Creepster' ? 'selected' : ''}>Creepster</option>
                            <option value="Orbitron" ${panel.content.font === 'Orbitron' ? 'selected' : ''}>Orbitron</option>
                        </select>
                    </div>
                    <div class="property-row">
                        <label>Color:</label>
                        <input type="color" id="textColor" value="${panel.content.color}">
                    </div>
                `;
            case 'image':
                return `
                    <div class="property-row">
                        <label>Image Fit:</label>
                        <select id="imageFit">
                            <option value="cover" ${panel.content.fit === 'cover' ? 'selected' : ''}>Cover</option>
                            <option value="contain" ${panel.content.fit === 'contain' ? 'selected' : ''}>Contain</option>
                            <option value="fill" ${panel.content.fit === 'fill' ? 'selected' : ''}>Fill</option>
                        </select>
                    </div>
                    <div class="property-row">
                        <button onclick="app.selectImage(${panel.id})" class="btn btn-secondary">
                            <i class="fas fa-image"></i> Change Image
                        </button>
                    </div>
                `;
            default:
                return '<p>No additional properties available.</p>';
        }
    }

    setupPropertyListeners() {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (!panel) return;

        // Position and size
        ['panelX', 'panelY', 'panelWidth', 'panelHeight'].forEach(id => {
            const input = document.getElementById(id);
            if (input) {
                input.addEventListener('input', () => this.updatePanelProperty(id, input.value));
            }
        });

        // Style properties
        ['panelBg', 'panelBorder', 'panelBorderColor', 'panelRadius', 'panelOpacity', 'panelShadow', 'imageFilter'].forEach(id => {
            const input = document.getElementById(id);
            if (input) {
                input.addEventListener('input', () => this.updatePanelStyle(id, input.value));
            }
        });

        // Content properties
        ['fontSize', 'fontFamily', 'textColor', 'imageFit'].forEach(id => {
            const input = document.getElementById(id);
            if (input) {
                input.addEventListener('input', () => this.updatePanelContent(id, input.value));
            }
        });
    }

    updatePanelProperty(property, value) {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        const panelElement = document.querySelector(`[data-panel-id="${this.selectedPanel}"]`);
        
        if (!panel || !panelElement) return;

        switch (property) {
            case 'panelX':
                panel.x = parseInt(value);
                panelElement.style.left = `${panel.x}px`;
                break;
            case 'panelY':
                panel.y = parseInt(value);
                panelElement.style.top = `${panel.y}px`;
                break;
            case 'panelWidth':
                panel.width = parseInt(value);
                panelElement.style.width = `${panel.width}px`;
                break;
            case 'panelHeight':
                panel.height = parseInt(value);
                panelElement.style.height = `${panel.height}px`;
                break;
        }
    }

    updatePanelStyle(property, value) {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        const panelElement = document.querySelector(`[data-panel-id="${this.selectedPanel}"]`);
        
        if (!panel || !panelElement) return;
        
        // Ensure style object exists
        if (!panel.style) panel.style = {};

        switch (property) {
            case 'panelBg':
                panel.style.background = value;
                break;
            case 'panelBorder':
                panel.style.borderWidth = parseInt(value);
                break;
            case 'panelBorderColor':
                panel.style.borderColor = value;
                break;
            case 'panelRadius':
                panel.style.borderRadius = parseInt(value);
                break;
            case 'panelOpacity':
                panel.style.opacity = parseInt(value) / 100;
                break;
            case 'panelShadow':
                panel.style.boxShadow = value;
                break;
            case 'imageFilter':
                panel.style.filter = value;
                // For filters, apply to image content immediately
                const img = panelElement.querySelector('img');
                if (img) img.style.filter = value;
                break;
        }
        
        this.applyPanelStyles(panelElement, panel);
    }

    setTransparentBg() {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        const panelElement = document.querySelector(`[data-panel-id="${this.selectedPanel}"]`);
        if (panel && panelElement) {
            panel.style.background = 'transparent';
            this.applyPanelStyles(panelElement, panel);
            // Update input visually if it exists, though color input can't show transparent well
            const input = document.getElementById('panelBg');
            if(input) input.value = '#ffffff'; 
        }
    }

    updatePanelContent(property, value) {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (!panel) return;
        
        this.saveState(); // Save before modifying

        switch (property) {
            case 'fontSize':
                panel.content.size = parseInt(value);
                break;
            case 'fontFamily':
                panel.content.font = value;
                break;
            case 'textColor':
                panel.content.color = value;
                break;
            case 'imageFit':
                panel.content.fit = value;
                break;
        }

        // Re-render the panel to apply changes
        this.refreshPanel(panel);
    }

    togglePreview() {
        document.body.classList.toggle('preview-mode');
        const isPreview = document.body.classList.contains('preview-mode');
        const btn = document.getElementById('previewBtn');
        
        if (isPreview) {
            btn.innerHTML = '<i class="fas fa-times"></i> Exit Preview';
            btn.classList.replace('btn-secondary', 'btn-primary');
            this.selectedPanel = null;
            this.updatePropertiesPanel();
            document.querySelectorAll('.content-panel').forEach(p => p.classList.remove('selected'));
        } else {
            btn.innerHTML = '<i class="fas fa-eye"></i> Preview';
            btn.classList.replace('btn-primary', 'btn-secondary');
        }
    }

    toggleTextStyle(style) {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (panel && panel.type === 'text') {
            this.saveState();
            panel.content[style] = !panel.content[style];
            this.refreshPanel(panel);
            this.updatePropertiesPanel(); // Update toolbar button states
        }
    }

    setTextAlign(align) {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (panel && panel.type === 'text') {
            this.saveState();
            panel.content.align = align;
            this.refreshPanel(panel);
            this.updatePropertiesPanel();
        }
    }

    refreshPanel(panel) {
        const panelElement = document.querySelector(`[data-panel-id="${panel.id}"]`);
        if (panelElement) {
            const existingContent = panelElement.querySelector('.panel-content');
            if (existingContent) {
                const contentElement = this.createPanelContent(panel);
                existingContent.replaceWith(contentElement);
            }
        }
    }

    selectImage(panelId) {
        const input = document.getElementById('imageInput');
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const panel = this.getCurrentPage().panels.get(panelId);
                    panel.content.src = e.target.result;
                    
                    // Re-render panel
                    const panelElement = document.querySelector(`[data-panel-id="${panelId}"]`);
                    if (panelElement) {
                        const existingContent = panelElement.querySelector('.panel-content');
                        if (existingContent) {
                            const contentElement = this.createPanelContent(panel);
                            existingContent.replaceWith(contentElement);
                        }
                    }
                };
                reader.readAsDataURL(file);
            }
        };
        input.click();
    }

    selectVideo(panelId) {
        const input = document.getElementById('videoInput');
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const panel = this.getCurrentPage().panels.get(panelId);
                    panel.content.src = e.target.result;
                    
                    // Re-render panel
                    const panelElement = document.querySelector(`[data-panel-id="${panelId}"]`);
                    if (panelElement) {
                        const existingContent = panelElement.querySelector('.panel-content');
                        if (existingContent) {
                            const contentElement = this.createPanelContent(panel);
                            existingContent.replaceWith(contentElement);
                        }
                    }
                };
                reader.readAsDataURL(file);
            }
        };
        input.click();
    }

    handleCanvasMouseDown(e) {
        // Ignore if clicking a resize handle or text content
        if (e.target.classList.contains('resize-handle') || e.target.getAttribute('contenteditable') === 'true') return;

        const panel = e.target.closest('.content-panel');
        if (panel) {
            const panelId = parseInt(panel.dataset.panelId);
            this.selectPanel(panelId);
            
            // Start dragging
            this.saveState(); // Save state before drag starts
            this.isDragging = true;
            this.dragStartPos = { x: panel.offsetLeft, y: panel.offsetTop };
            this.dragOffset = {
                x: e.clientX - panel.offsetLeft,
                y: e.clientY - panel.offsetTop
            };
        } else {
            // Clicked on empty canvas
            this.selectedPanel = null;
            this.updatePropertiesPanel();
            document.querySelectorAll('.content-panel').forEach(p => p.classList.remove('selected'));
        }
    }

    handleCanvasMouseMove(e) {
        if (this.isDragging && this.selectedPanel) {
            const panel = this.getCurrentPage().panels.get(this.selectedPanel);
            const panelElement = document.querySelector(`[data-panel-id="${this.selectedPanel}"]`);
            
            if (panel && panelElement) {
                let newX = e.clientX - this.dragOffset.x;
                let newY = e.clientY - this.dragOffset.y;
                
                // Smart Snap
                const snapResult = this.calculateSnap(panel, newX, newY);
                newX = snapResult.x;
                newY = snapResult.y;

                // Apply
                panel.x = newX;
                panel.y = newY;
                
                panelElement.style.left = `${panel.x}px`;
                panelElement.style.top = `${panel.y}px`;
                
                // Update properties
                this.updatePropertiesPanelInputs();
            }
        }
    }

    handleCanvasMouseUp(e) {
        if (this.isDragging) {
            this.isDragging = false;
            this.dragOffset = null;
            this.hideSnapLines();
            
            // Check if actually moved
            const panel = this.getCurrentPage().panels.get(this.selectedPanel);
            if (panel && (panel.x !== this.dragStartPos.x || panel.y !== this.dragStartPos.y)) {
                // Movement confirmed, state was saved on down
            } else {
                // Didn't move, remove the state we saved on mousedown to avoid clutter
                if (this.history.length > 0) {
                     // Simple optimization: if we saved on mousedown but didn't move, we could pop. 
                     // But simplest is to just leave it, robust enough.
                }
            }
        }
    }

    calculateSnap(activePanel, x, y) {
        const threshold = 10;
        let snappedX = x;
        let snappedY = y;
        
        let showLineX = false;
        let showLineY = false;
        
        const centerX = x + activePanel.width / 2;
        const centerY = y + activePanel.height / 2;
        const rightX = x + activePanel.width;
        const bottomY = y + activePanel.height;

        // Snap to Grid first
        if (this.gridSize > 0) {
            snappedX = Math.round(snappedX / this.gridSize) * this.gridSize;
            snappedY = Math.round(snappedY / this.gridSize) * this.gridSize;
        }

        // Snap to other panels
        this.getCurrentPage().panels.forEach(other => {
            if (other.id === activePanel.id) return;
            
            const otherCenterX = other.x + other.width / 2;
            const otherCenterY = other.y + other.height / 2;
            const otherRight = other.x + other.width;
            const otherBottom = other.y + other.height;

            // X Snapping (Left, Center, Right)
            if (Math.abs(x - other.x) < threshold) { snappedX = other.x; showLineX = true; }
            else if (Math.abs(x - otherRight) < threshold) { snappedX = otherRight; showLineX = true; }
            else if (Math.abs(centerX - otherCenterX) < threshold) { snappedX = otherCenterX - activePanel.width/2; showLineX = true; }
            
            // Y Snapping (Top, Center, Bottom)
            if (Math.abs(y - other.y) < threshold) { snappedY = other.y; showLineY = true; }
            else if (Math.abs(y - otherBottom) < threshold) { snappedY = otherBottom; showLineY = true; }
            else if (Math.abs(centerY - otherCenterY) < threshold) { snappedY = otherCenterY - activePanel.height/2; showLineY = true; }
        });

        // Update snap lines UI
        const lineX = document.querySelector('.snap-line-x');
        const lineY = document.querySelector('.snap-line-y');
        
        if (showLineX) {
            lineX.style.left = `${snappedX}px`; // Simplified visual
            lineX.classList.remove('hidden');
        } else {
            lineX.classList.add('hidden');
        }

        if (showLineY) {
            lineY.style.top = `${snappedY}px`;
            lineY.classList.remove('hidden');
        } else {
            lineY.classList.add('hidden');
        }

        return { x: snappedX, y: snappedY };
    }

    hideSnapLines() {
        document.querySelector('.snap-line-x').classList.add('hidden');
        document.querySelector('.snap-line-y').classList.add('hidden');
    }

    updatePropertiesPanelInputs() {
        // Just update the numbers in the sidebar without full re-render
        if (!this.selectedPanel) return;
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        const xInput = document.getElementById('panelX');
        const yInput = document.getElementById('panelY');
        const wInput = document.getElementById('panelWidth');
        const hInput = document.getElementById('panelHeight');
        
        if (xInput) xInput.value = panel.x;
        if (yInput) yInput.value = panel.y;
        if (wInput) wInput.value = panel.width;
        if (hInput) hInput.value = panel.height;
    }

    startResize(e, panelElement, handle) {
        e.preventDefault();
        
        const panelId = parseInt(panelElement.dataset.panelId);
        const panel = this.getCurrentPage().panels.get(panelId);
        
        if (!panel) return;

        this.saveState(); // Save before resize

        const startX = e.clientX;
        const startY = e.clientY;
        const startWidth = panel.width;
        const startHeight = panel.height;
        const startLeft = panel.x;
        const startTop = panel.y;

        const onMouseMove = (e) => {
            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;

            let newWidth = startWidth;
            let newHeight = startHeight;
            let newLeft = startLeft;
            let newTop = startTop;

            if (handle.includes('e')) newWidth = startWidth + deltaX;
            if (handle.includes('w')) {
                newWidth = startWidth - deltaX;
                newLeft = startLeft + deltaX;
            }
            if (handle.includes('s')) newHeight = startHeight + deltaY;
            if (handle.includes('n')) {
                newHeight = startHeight - deltaY;
                newTop = startTop + deltaY;
            }

            // Minimum size constraints
            newWidth = Math.max(50, newWidth);
            newHeight = Math.max(50, newHeight);

            // Snap to grid
            if (this.gridSize > 0) {
                newWidth = Math.round(newWidth / this.gridSize) * this.gridSize;
                newHeight = Math.round(newHeight / this.gridSize) * this.gridSize;
                newLeft = Math.round(newLeft / this.gridSize) * this.gridSize;
                newTop = Math.round(newTop / this.gridSize) * this.gridSize;
            }

            // Update panel
            panel.width = newWidth;
            panel.height = newHeight;
            panel.x = newLeft;
            panel.y = newTop;

            // Update DOM
            panelElement.style.width = `${newWidth}px`;
            panelElement.style.height = `${newHeight}px`;
            panelElement.style.left = `${newLeft}px`;
            panelElement.style.top = `${newTop}px`;

            this.updatePropertiesPanelInputs();
        };

        const onMouseUp = () => {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    }

    applyTemplate(templateName) {
        const currentPage = this.pages.get(this.currentPage);
        currentPage.template = templateName;
        
        const canvas = document.getElementById('canvas');
        canvas.className = `canvas template-${templateName}`;

        // Apply template-specific layouts
        switch (templateName) {
            case 'magazine':
                this.applyMagazineLayout();
                break;
            case 'comic':
                this.applyComicLayout();
                break;
            case 'zine':
                this.applyZineLayout();
                break;
            case 'noir':
                this.applyNoirLayout();
                break;
            case 'cyberpunk':
                this.applyCyberpunkLayout();
                break;
        }
    }

    applyMagazineLayout() {
        // Clear existing panels
        this.getCurrentPage().panels.clear();
        
        // Add typical magazine layout
        this.addPanel('text', 50, 50, 700, 100); // Header
        this.addPanel('image', 50, 170, 350, 300); // Main image
        this.addPanel('text', 420, 170, 330, 300); // Article text
        this.addPanel('text', 50, 490, 700, 200); // Body text
    }

    applyComicLayout() {
        // Clear existing panels
        this.getCurrentPage().panels.clear();
        
        // Add comic panel layout
        this.addPanel('mixed', 50, 50, 340, 250); // Panel 1
        this.addPanel('mixed', 410, 50, 340, 250); // Panel 2
        this.addPanel('mixed', 50, 320, 700, 200); // Panel 3
        this.addPanel('mixed', 50, 540, 340, 200); // Panel 4
        this.addPanel('mixed', 410, 540, 340, 200); // Panel 5
    }

    applyZineLayout() {
        // Artistic, asymmetric layout
        this.getCurrentPage().panels.clear();
        
        this.addPanel('text', 80, 80, 200, 150);
        this.addPanel('image', 300, 50, 250, 180);
        this.addPanel('text', 580, 100, 150, 300);
        this.addPanel('image', 100, 280, 400, 200);
        this.addPanel('text', 520, 450, 200, 100);
    }

    applyNoirLayout() {
        // Dark, dramatic layout
        this.getCurrentPage().panels.clear();
        
        this.addPanel('image', 0, 0, 800, 400); // Full-width dramatic image
        this.addPanel('text', 50, 420, 300, 200); // Noir text
        this.addPanel('text', 400, 420, 350, 200); // Story text
    }

    applyCyberpunkLayout() {
        // Futuristic, tech-inspired layout
        this.getCurrentPage().panels.clear();
        
        this.addPanel('text', 50, 50, 200, 80); // Tech header
        this.addPanel('image', 270, 50, 480, 300); // Main visual
        this.addPanel('text', 50, 150, 200, 400); // Data stream
        this.addPanel('mixed', 50, 570, 700, 150); // Terminal
    }

    setBackground(type, value) {
        const currentPage = this.pages.get(this.currentPage);
        const canvas = document.getElementById('canvas');
        
        if (type === 'color') {
            currentPage.background = value;
            canvas.style.background = value;
        } else if (type === 'image') {
            const reader = new FileReader();
            reader.onload = (e) => {
                currentPage.background = `url(${e.target.result})`;
                canvas.style.background = `url(${e.target.result}) center/cover`;
            };
            reader.readAsDataURL(value);
        }
    }

    setGridSize(size) {
        this.gridSize = size;
        document.documentElement.style.setProperty('--grid-size', `${size}px`);
        document.getElementById('gridSizeValue').textContent = `${size}px`;
    }

    zoom(factor) {
        this.zoomLevel *= factor;
        this.zoomLevel = Math.max(0.1, Math.min(3, this.zoomLevel));
        
        const canvas = document.getElementById('canvas');
        canvas.style.transform = `scale(${this.zoomLevel})`;
        
        document.getElementById('zoomLevel').textContent = `${Math.round(this.zoomLevel * 100)}%`;
    }

    resetZoom() {
        this.zoomLevel = 1;
        const canvas = document.getElementById('canvas');
        canvas.style.transform = 'scale(1)';
        document.getElementById('zoomLevel').textContent = '100%';
    }

    updateLayersList() {
        const layersList = document.getElementById('layersList');
        const currentPage = this.pages.get(this.currentPage);
        
        layersList.innerHTML = '';
        
        // Sort panels by z-index (highest first)
        const sortedPanels = Array.from(currentPage.panels.values())
            .sort((a, b) => b.zIndex - a.zIndex);

        sortedPanels.forEach(panel => {
            const layerItem = document.createElement('div');
            layerItem.className = 'layer-item';
            layerItem.dataset.panelId = panel.id;
            
            layerItem.innerHTML = `
                <span>
                    <i class="fas fa-${this.getPanelIcon(panel.type)}"></i>
                    ${panel.type} ${panel.id}
                </span>
                <button onclick="app.deletePanel(${panel.id})" class="btn-small">
                    <i class="fas fa-trash"></i>
                </button>
            `;
            
            layerItem.addEventListener('click', () => this.selectPanel(panel.id));
            layersList.appendChild(layerItem);
        });
    }

    getPanelIcon(type) {
        const icons = {
            text: 'font',
            image: 'image',
            video: 'play',
            mixed: 'layer-group'
        };
        return icons[type] || 'square';
    }

    deletePanel(panelId) {
        const currentPage = this.pages.get(this.currentPage);
        currentPage.panels.delete(panelId);
        
        const panelElement = document.querySelector(`[data-panel-id="${panelId}"]`);
        if (panelElement) {
            panelElement.remove();
        }
        
        if (this.selectedPanel === panelId) {
            this.selectedPanel = null;
            this.updatePropertiesPanel();
        }
        
        this.updateLayersList();
    }

    getNextZIndex() {
        const currentPage = this.pages.get(this.currentPage);
        const maxZ = Math.max(0, ...Array.from(currentPage.panels.values()).map(p => p.zIndex));
        return maxZ + 1;
    }

    getCurrentPage() {
        return this.pages.get(this.currentPage);
    }

    showContextMenu(x, y) {
        const contextMenu = document.getElementById('contextMenu');
        contextMenu.style.left = `${x}px`;
        contextMenu.style.top = `${y}px`;
        contextMenu.classList.add('active');
    }

    hideContextMenu() {
        document.getElementById('contextMenu').classList.remove('active');
    }

    handleContextAction(action) {
        if (!this.selectedPanel) return;

        switch (action) {
            case 'copy':
                this.copyPanel();
                break;
            case 'paste':
                this.pastePanel();
                break;
            case 'duplicate':
                this.duplicatePanel();
                break;
            case 'delete':
                this.deletePanel(this.selectedPanel);
                break;
            case 'bringForward':
                this.bringForward();
                break;
            case 'sendBackward':
                this.sendBackward();
                break;
        }
    }

    copyPanel() {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (panel) {
            this.clipboard = JSON.parse(JSON.stringify(panel));
        }
    }

    pastePanel() {
        if (this.clipboard) {
            const newPanel = JSON.parse(JSON.stringify(this.clipboard));
            newPanel.id = this.nextPanelId++;
            newPanel.x += 20;
            newPanel.y += 20;
            newPanel.zIndex = this.getNextZIndex();
            
            this.getCurrentPage().panels.set(newPanel.id, newPanel);
            this.renderPanel(newPanel);
            this.selectPanel(newPanel.id);
            this.updateLayersList();
        }
    }

    duplicatePanel() {
        this.copyPanel();
        this.pastePanel();
    }

    bringForward() {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (panel) {
            panel.zIndex = this.getNextZIndex();
            const panelElement = document.querySelector(`[data-panel-id="${this.selectedPanel}"]`);
            panelElement.style.zIndex = panel.zIndex;
            this.updateLayersList();
        }
    }

    sendBackward() {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (panel && panel.zIndex > 1) {
            panel.zIndex = Math.max(1, panel.zIndex - 1);
            const panelElement = document.querySelector(`[data-panel-id="${this.selectedPanel}"]`);
            panelElement.style.zIndex = panel.zIndex;
            this.updateLayersList();
        }
    }

    handleKeyboard(e) {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;

        if (e.ctrlKey || e.metaKey) {
            switch (e.key.toLowerCase()) {
                case 'c':
                    if (this.selectedPanel) {
                        e.preventDefault();
                        this.copyPanel();
                    }
                    break;
                case 'v':
                    e.preventDefault();
                    this.pastePanel();
                    break;
                case 's':
                    e.preventDefault();
                    this.saveProject();
                    break;
                case 'z':
                    e.preventDefault();
                    this.undo();
                    break;
                case 'y':
                    e.preventDefault();
                    this.redo();
                    break;
            }
        } else {
            switch (e.key) {
                case 'Delete':
                case 'Backspace':
                    if (this.selectedPanel && !e.target.contentEditable) {
                        this.deletePanel(this.selectedPanel);
                    }
                    break;
                case 'Escape':
                    this.selectedPanel = null;
                    this.updatePropertiesPanel();
                    document.querySelectorAll('.content-panel').forEach(p => p.classList.remove('selected'));
                    break;
            }
        }
    }

    openAIModal() {
        document.getElementById('aiModal').classList.add('active');
    }

    openExportModal() {
        document.getElementById('exportModal').classList.add('active');
    }

    closeModal(modalId) {
        document.getElementById(modalId).classList.remove('active');
    }

    handleAIAction(action) {
        const prompt = document.getElementById('aiPrompt');
        
        switch (action) {
            case 'generateText':
                prompt.value = 'Generate engaging text content for a magazine article about...';
                break;
            case 'suggestLayout':
                prompt.value = 'Suggest a creative layout for a modern art magazine page';
                break;
            case 'colorScheme':
                prompt.value = 'Suggest a color scheme for a cyberpunk-themed zine';
                break;
            case 'rewriteText':
                prompt.value = 'Rewrite the selected text to sound more...';
                break;
        }
        
        prompt.focus();
    }

    async generateAIContent() {
        const prompt = document.getElementById('aiPrompt').value;
        const responseDiv = document.getElementById('aiResponse');
        
        if (!prompt.trim()) return;

        responseDiv.innerHTML = '<div class="loading">Generating content...</div>';

        try {
            // Use websim's LLM integration
            const response = await websim.chat.completions.create({
                messages: [
                    {
                        role: 'system',
                        content: 'You are a creative assistant helping to create digital magazines and comics. Provide helpful, creative suggestions and content.'
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ]
            });

            responseDiv.innerHTML = `
                <div class="ai-result">
                    <p><strong>AI Response:</strong></p>
                    <div>${response.content.replace(/\n/g, '<br>')}</div>
                    <div style="margin-top: 1rem;">
                        <button onclick="app.applyAIContent('${response.content.replace(/'/g, "\\'")}');" class="btn btn-primary">
                            Apply to Selected Panel
                        </button>
                    </div>
                </div>
            `;
        } catch (error) {
            responseDiv.innerHTML = `<div style="color: var(--danger-color);">Error: ${error.message}</div>`;
        }
    }

    applyAIContent(content) {
        if (!this.selectedPanel) {
            alert('Please select a text panel first.');
            return;
        }

        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (panel && panel.type === 'text') {
            panel.content.text = content;
            
            // Re-render the panel
            const panelElement = document.querySelector(`[data-panel-id="${this.selectedPanel}"]`);
            if (panelElement) {
                const existingContent = panelElement.querySelector('.panel-content');
                if (existingContent) {
                    const contentElement = this.createPanelContent(panel);
                    existingContent.replaceWith(contentElement);
                }
            }
        }

        this.closeModal('aiModal');
    }

    saveProject() {
        const projectData = {
            version: '1.0',
            created: new Date().toISOString(),
            pages: Object.fromEntries(this.pages),
            settings: {
                gridSize: this.gridSize,
                nextPanelId: this.nextPanelId
            }
        };

        const dataStr = JSON.stringify(projectData, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(dataBlob);
        link.download = 'magazine-project.magproj';
        link.click();
    }

    loadProject() {
        const input = document.getElementById('fileInput');
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    try {
                        const projectData = JSON.parse(e.target.result);
                        this.loadProjectData(projectData);
                    } catch (error) {
                        alert('Error loading project file: ' + error.message);
                    }
                };
                reader.readAsText(file);
            }
        };
        input.click();
    }

    loadProjectData(projectData) {
        // Clear existing pages
        this.pages.clear();
        document.querySelectorAll('.page-tab:not(.add-page-tab)').forEach(tab => tab.remove());

        // Load pages
        for (const [pageId, pageData] of Object.entries(projectData.pages)) {
            const page = {
                ...pageData,
                panels: new Map(Object.entries(pageData.panels))
            };
            this.pages.set(parseInt(pageId), page);
            
            if (parseInt(pageId) > 1) {
                this.createPageTab(parseInt(pageId));
            }
        }

        // Load settings
        if (projectData.settings) {
            this.gridSize = projectData.settings.gridSize || 20;
            this.nextPanelId = projectData.settings.nextPanelId || 1;
            this.setGridSize(this.gridSize);
        }

        // Switch to first page
        const firstPageId = Math.min(...this.pages.keys());
        this.switchToPage(firstPageId);
    }

    async exportProject(type) {
        switch (type) {
            case 'html':
                await this.exportHTML();
                break;
            case 'project':
                this.saveProject();
                break;
            case 'images':
                await this.exportImages();
                break;
        }
        
        this.closeModal('exportModal');
    }

    async exportHTML() {
        const htmlContent = this.generateHTMLExport();
        const blob = new Blob([htmlContent], { type: 'text/html' });
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'magazine.html';
        link.click();
    }

    generateHTMLExport() {
        let pagesHTML = '';
        
        for (const [pageId, page] of this.pages) {
            let panelsHTML = '';
            
            for (const [panelId, panel] of page.panels) {
                panelsHTML += this.generatePanelHTML(panel);
            }
            
            pagesHTML += `
                <div class="magazine-page" data-page="${pageId}" style="
                    position: relative;
                    width: 800px;
                    height: 1200px;
                    background: ${page.background};
                    margin: 2rem auto;
                    box-shadow: 0 10px 30px rgba(0,0,0,0.2);
                    ${pageId > 1 ? 'display: none;' : ''}
                ">
                    ${panelsHTML}
                </div>
            `;
        }

        return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Digital Magazine</title>
    <style>
        body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            padding: 2rem;
            background: #f5f5f5;
        }
        .magazine-container {
            max-width: 900px;
            margin: 0 auto;
        }
        .magazine-nav {
            text-align: center;
            margin-bottom: 2rem;
        }
        .nav-btn {
            padding: 0.5rem 1rem;
            margin: 0 0.5rem;
            background: #6366f1;
            color: white;
            border: none;
            border-radius: 8px;
            cursor: pointer;
        }
        .nav-btn:hover {
            background: #5856eb;
        }
        .nav-btn:disabled {
            background: #ccc;
            cursor: not-allowed;
        }
        .panel-content {
            position: absolute;
            border-radius: 4px;
            overflow: hidden;
        }
        .text-content {
            padding: 1rem;
            line-height: 1.6;
        }
        .image-content {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }
    </style>
</head>
<body>
    <div class="magazine-container">
        <div class="magazine-nav">
            <button class="nav-btn" onclick="previousPage()" id="prevBtn">← Previous</button>
            <span id="pageIndicator">Page 1 of ${this.pages.size}</span>
            <button class="nav-btn" onclick="nextPage()" id="nextBtn">Next →</button>
        </div>
        
        ${pagesHTML}
    </div>

    <script>
        let currentPage = 1;
        const totalPages = ${this.pages.size};
        
        function showPage(pageNum) {
            document.querySelectorAll('.magazine-page').forEach(page => {
                page.style.display = 'none';
            });
            
            const targetPage = document.querySelector('[data-page="' + pageNum + '"]');
            if (targetPage) {
                targetPage.style.display = 'block';
            }
            
            document.getElementById('pageIndicator').textContent = 'Page ' + pageNum + ' of ' + totalPages;
            document.getElementById('prevBtn').disabled = pageNum <= 1;
            document.getElementById('nextBtn').disabled = pageNum >= totalPages;
        }
        
        function nextPage() {
            if (currentPage < totalPages) {
                currentPage++;
                showPage(currentPage);
            }
        }
        
        function previousPage() {
            if (currentPage > 1) {
                currentPage--;
                showPage(currentPage);
            }
        }
        
        // Initialize
        showPage(1);
    </script>
</body>
</html>
        `;
    }

    generatePanelHTML(panel) {
        let contentHTML = '';
        
        switch (panel.type) {
            case 'text':
                contentHTML = `<div class="text-content" style="
                    font-family: ${panel.content.font || 'Inter'};
                    font-size: ${panel.content.size || 16}px;
                    color: ${panel.content.color || '#374151'};
                ">${panel.content.text}</div>`;
                break;
                
            case 'image':
                if (panel.content.src) {
                    contentHTML = `<img src="${panel.content.src}" alt="${panel.content.alt || ''}" class="image-content" style="object-fit: ${panel.content.fit || 'cover'};">`;
                }
                break;
                
            case 'video':
                if (panel.content.src) {
                    contentHTML = `<video src="${panel.content.src}" style="width: 100%; height: 100%;" ${panel.content.controls ? 'controls' : ''}></video>`;
                }
                break;
                
            case 'mixed':
                contentHTML = `<div style="padding: 1rem;">${panel.content.text}</div>`;
                break;
        }
        
        return `
            <div class="panel-content" style="
                left: ${panel.x}px;
                top: ${panel.y}px;
                width: ${panel.width}px;
                height: ${panel.height}px;
                z-index: ${panel.zIndex};
                background: ${panel.style.background || 'transparent'};
                opacity: ${panel.style.opacity || 1};
                ${panel.style.borderWidth ? `border: ${panel.style.borderWidth}px solid #ddd;` : ''}
            ">
                ${contentHTML}
            </div>
        `;
    }

    async exportImages() {
        alert('Image export functionality requires server-side rendering. Use the HTML export for now.');
    }

    // History System
    saveState() {
        if (this.isUndoing) return;

        // Serialize current state
        const state = {
            pages: Array.from(this.pages.entries()).map(([id, page]) => ({
                ...page,
                panels: Array.from(page.panels.entries())
            })),
            currentPage: this.currentPage,
            nextPanelId: this.nextPanelId
        };

        // Add to history
        this.history = this.history.slice(0, this.historyIndex + 1);
        this.history.push(JSON.stringify(state));
        this.historyIndex++;

        // Limit history size
        if (this.history.length > this.maxHistory) {
            this.history.shift();
            this.historyIndex--;
        }

        this.updateUndoRedoButtons();
    }

    undo() {
        if (this.historyIndex > 0) {
            this.isUndoing = true;
            this.historyIndex--;
            this.loadState(this.history[this.historyIndex]);
            this.isUndoing = false;
            this.updateUndoRedoButtons();
        }
    }

    redo() {
        if (this.historyIndex < this.history.length - 1) {
            this.isUndoing = true;
            this.historyIndex++;
            this.loadState(this.history[this.historyIndex]);
            this.isUndoing = false;
            this.updateUndoRedoButtons();
        }
    }

    loadState(jsonState) {
        const state = JSON.parse(jsonState);
        
        // Restore Pages Map and Panels Maps
        this.pages = new Map(state.pages.map(pageData => {
            const page = { ...pageData };
            page.panels = new Map(pageData.panels);
            return [page.id, page];
        }));

        this.currentPage = state.currentPage;
        this.nextPanelId = state.nextPanelId;

        // Re-render UI
        this.renderCurrentPage();
        
        // Re-create tabs if needed (simplified check)
        const tabsContainer = document.querySelector('.page-tabs');
        // Clear existing tabs except add button
        Array.from(tabsContainer.children).forEach(child => {
            if (child.classList.contains('page-tab')) child.remove();
        });
        
        // Add back tabs
        for (const pageId of this.pages.keys()) {
            this.createPageTab(pageId);
        }
        
        // Set active tab
        document.querySelectorAll('.page-tab').forEach(tab => {
            tab.classList.toggle('active', parseInt(tab.dataset.page) === this.currentPage);
        });
        
        // Clear selection
        this.selectedPanel = null;
        this.updatePropertiesPanel();
    }

    updateUndoRedoButtons() {
        document.getElementById('undoBtn').disabled = this.historyIndex <= 0;
        document.getElementById('redoBtn').disabled = this.historyIndex >= this.history.length - 1;
        
        document.getElementById('undoBtn').style.opacity = this.historyIndex <= 0 ? 0.5 : 1;
        document.getElementById('redoBtn').style.opacity = this.historyIndex >= this.history.length - 1 ? 0.5 : 1;
    }
}

// Initialize the app
const app = new MagGenApp();

// Make app globally available for onclick handlers
window.app = app;