class MagGenApp {
    constructor() {
        this.currentPage = 1;
        this.pages = new Map();
        this.selectedPanel = null;
        this.clipboard = null;
        this.zoomLevel = 1;
        this.gridSize = 20;
        this.nextPanelId = 1;
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.createInitialPage();
        // Ensure DOM is ready before setting up grid size
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.setupGridSize());
        } else {
            this.setupGridSize();
        }
    }

    setupEventListeners() {
        // Header buttons
        document.getElementById('addPageBtn').addEventListener('click', () => this.addPage());
        document.getElementById('aiAssistBtn').addEventListener('click', () => this.openAIModal());
        document.getElementById('saveBtn').addEventListener('click', () => this.saveProject());
        document.getElementById('loadBtn').addEventListener('click', () => this.loadProject());
        document.getElementById('exportBtn').addEventListener('click', () => this.openExportModal());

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
        const newPageId = Math.max(...this.pages.keys()) + 1;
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
            style: {}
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
                return { text: 'Click to edit text...', font: 'Inter', size: 16, color: '#374151' };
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
        panelElement.style.cssText = `
            left: ${panel.x}px;
            top: ${panel.y}px;
            width: ${panel.width}px;
            height: ${panel.height}px;
            z-index: ${panel.zIndex};
        `;

        // Add content based on type
        const contentElement = this.createPanelContent(panel);
        panelElement.appendChild(contentElement);

        // Add resize handles
        this.addResizeHandles(panelElement);

        // Add event listeners for dragging
        this.setupPanelInteractions(panelElement);

        canvas.appendChild(panelElement);
    }

    setupPanelInteractions(panelElement) {
        let isDragging = false;
        let dragOffset = { x: 0, y: 0 };

        panelElement.addEventListener('mousedown', (e) => {
            // Don't start dragging if clicking on resize handles
            if (e.target.classList.contains('resize-handle')) return;
            
            e.preventDefault();
            e.stopPropagation();
            
            const panelId = parseInt(panelElement.dataset.panelId);
            this.selectPanel(panelId);
            
            isDragging = true;
            const rect = panelElement.getBoundingClientRect();
            const canvasRect = document.getElementById('canvas').getBoundingClientRect();
            
            dragOffset = {
                x: e.clientX - rect.left,
                y: e.clientY - rect.top
            };

            const handleMouseMove = (e) => {
                if (!isDragging) return;
                
                const canvasRect = document.getElementById('canvas').getBoundingClientRect();
                const panel = this.getCurrentPage().panels.get(panelId);
                
                if (panel) {
                    const newX = e.clientX - canvasRect.left - dragOffset.x;
                    const newY = e.clientY - canvasRect.top - dragOffset.y;
                    
                    // Snap to grid
                    panel.x = Math.round(newX / this.gridSize) * this.gridSize;
                    panel.y = Math.round(newY / this.gridSize) * this.gridSize;
                    
                    // Ensure panel stays within canvas bounds
                    panel.x = Math.max(0, Math.min(panel.x, 800 - panel.width));
                    panel.y = Math.max(0, Math.min(panel.y, 1200 - panel.height));
                    
                    panelElement.style.left = `${panel.x}px`;
                    panelElement.style.top = `${panel.y}px`;
                    
                    // Update properties panel if this panel is selected
                    if (this.selectedPanel === panelId) {
                        this.updatePropertiesPanel();
                    }
                }
            };

            const handleMouseUp = () => {
                isDragging = false;
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
            };

            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        });
    }

    createPanelContent(panel) {
        const content = document.createElement('div');
        content.className = 'panel-content';
        // Make sure content doesn't interfere with dragging
        content.style.pointerEvents = 'none';

        switch (panel.type) {
            case 'text':
                content.innerHTML = `<div class="text-content" contenteditable="true" style="pointer-events: auto;">${panel.content.text}</div>`;
                const textElement = content.querySelector('.text-content');
                textElement.addEventListener('blur', (e) => {
                    panel.content.text = e.target.textContent;
                });
                // Prevent dragging when editing text
                textElement.addEventListener('mousedown', (e) => e.stopPropagation());
                break;

            case 'image':
                if (panel.content.src) {
                    content.innerHTML = `<img src="${panel.content.src}" alt="${panel.content.alt}" class="image-content" style="pointer-events: auto;">`;
                } else {
                    content.innerHTML = `
                        <div class="image-placeholder" style="display: flex; align-items: center; justify-content: center; height: 100%; background: #f3f4f6; border: 2px dashed #d1d5db; cursor: pointer; pointer-events: auto;">
                            <div style="text-align: center; color: #6b7280;">
                                <i class="fas fa-image" style="font-size: 2rem; margin-bottom: 0.5rem;"></i>
                                <p>Click to add image</p>
                            </div>
                        </div>
                    `;
                    content.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.selectImage(panel.id);
                    });
                }
                break;

            case 'video':
                if (panel.content.src) {
                    content.innerHTML = `<video src="${panel.content.src}" class="video-content" ${panel.content.controls ? 'controls' : ''} style="pointer-events: auto;"></video>`;
                } else {
                    content.innerHTML = `
                        <div class="video-placeholder" style="display: flex; align-items: center; justify-content: center; height: 100%; background: #f3f4f6; border: 2px dashed #d1d5db; cursor: pointer; pointer-events: auto;">
                            <div style="text-align: center; color: #6b7280;">
                                <i class="fas fa-play" style="font-size: 2rem; margin-bottom: 0.5rem;"></i>
                                <p>Click to add video</p>
                            </div>
                        </div>
                    `;
                    content.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.selectVideo(panel.id);
                    });
                }
                break;

            case 'mixed':
                content.className = 'mixed-content';
                content.style.pointerEvents = 'auto';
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
        }
    }

    updatePropertiesPanel() {
        const propertiesContent = document.getElementById('propertiesContent');
        
        if (!this.selectedPanel) {
            propertiesContent.innerHTML = '<p class="no-selection">Select a panel to edit properties</p>';
            return;
        }

        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (!panel) return;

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
                <h4>Style</h4>
                <div class="property-row">
                    <label>Background:</label>
                    <input type="color" id="panelBg" value="${panel.style.background || '#ffffff'}">
                </div>
                <div class="property-row">
                    <label>Border:</label>
                    <input type="range" id="panelBorder" min="0" max="10" value="${panel.style.borderWidth || 0}">
                </div>
                <div class="property-row">
                    <label>Opacity:</label>
                    <input type="range" id="panelOpacity" min="0" max="100" value="${(panel.style.opacity || 1) * 100}">
                </div>
            </div>
        `;

        // Add event listeners for property changes
        this.setupPropertyListeners();
    }

    getContentProperties(panel) {
        switch (panel.type) {
            case 'text':
                return `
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
        ['panelBg', 'panelBorder', 'panelOpacity'].forEach(id => {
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

        switch (property) {
            case 'panelBg':
                panel.style.background = value;
                panelElement.style.background = value;
                break;
            case 'panelBorder':
                panel.style.borderWidth = parseInt(value);
                panelElement.style.border = `${value}px solid #ddd`;
                break;
            case 'panelOpacity':
                panel.style.opacity = parseInt(value) / 100;
                panelElement.style.opacity = panel.style.opacity;
                break;
        }
    }

    updatePanelContent(property, value) {
        const panel = this.getCurrentPage().panels.get(this.selectedPanel);
        if (!panel) return;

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
        const panelElement = document.querySelector(`[data-panel-id="${this.selectedPanel}"]`);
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
        const panel = e.target.closest('.content-panel');
        if (panel) {
            const panelId = parseInt(panel.dataset.panelId);
            this.selectPanel(panelId);
            
            // Start dragging
            this.isDragging = true;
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
                panel.x = e.clientX - this.dragOffset.x;
                panel.y = e.clientY - this.dragOffset.y;
                
                // Snap to grid
                panel.x = Math.round(panel.x / this.gridSize) * this.gridSize;
                panel.y = Math.round(panel.y / this.gridSize) * this.gridSize;
                
                panelElement.style.left = `${panel.x}px`;
                panelElement.style.top = `${panel.y}px`;
            }
        }
    }

    handleCanvasMouseUp(e) {
        this.isDragging = false;
        this.dragOffset = null;
    }

    startResize(e, panelElement, handle) {
        e.preventDefault();
        e.stopPropagation();
        
        const panelId = parseInt(panelElement.dataset.panelId);
        const panel = this.getCurrentPage().panels.get(panelId);
        
        if (!panel) return;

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
            newWidth = Math.round(newWidth / this.gridSize) * this.gridSize;
            newHeight = Math.round(newHeight / this.gridSize) * this.gridSize;
            newLeft = Math.round(newLeft / this.gridSize) * this.gridSize;
            newTop = Math.round(newTop / this.gridSize) * this.gridSize;

            // Ensure panel stays within canvas bounds
            newLeft = Math.max(0, Math.min(newLeft, 800 - newWidth));
            newTop = Math.max(0, Math.min(newTop, 1200 - newHeight));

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

            // Update properties panel
            if (this.selectedPanel === panelId) {
                this.updatePropertiesPanel();
            }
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
        if (e.ctrlKey || e.metaKey) {
            switch (e.key) {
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
                    // TODO: Implement undo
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
        // This would capture each page as an image
        // For now, we'll show a message that this feature needs server-side rendering
        alert('Image export functionality requires server-side rendering. Use the HTML export for now.');
    }
}

// Initialize the app
const app = new MagGenApp();

// Make app globally available for onclick handlers
window.app = app;