// 增强版弹窗式标签页管理器
class TabManagerPopup {
  constructor() {
    this.tabs = [];
    this.allTabs = []; // 存储所有标签页
    this.filteredTabs = [];
    this.searchQuery = '';
    this.currentView = 'all'; // 固定为 'all'，不再支持分组视图
    this.currentFilter = ''; // 过滤条件
    this.currentWindow = 'current'; // 窗口过滤：'current' | 'all'
    this.customTabNames = {}; // 存储自定义标签名 {tabId: customName}
    this.groupedTabs = {};
    this.commandMode = false; // 命令模式
    this.completionMode = false; // 自动补全模式
    this.selectedSuggestion = -1; // 当前选中的建议
    this.suggestions = []; // 当前建议列表
    this.interactiveMode = false; // 交互式选择模式
    this.interactiveItems = []; // 交互式选择项
    this.currentCommand = ''; // 当前执行的命令
    this.currentArgs = ''; // 当前命令的参数
    this.currentLevel = 'groups'; // 当前层级: 'groups' | 'tabs'
    this.selectedGroup = -1; // 选中的分组索引
    this.selectedTab = -1; // 选中的标签页索引
    this.groupList = []; // 分组列表
    this.searchMode = false; // 搜索模式键盘导航
    this.selectedSearchResult = -1; // 搜索结果中选中的索引
    this.previewedTabs = new Set(); // 已预览的标签页ID集合
    this.generalNavMode = false; // 普通导航模式（搜索框为空时的键盘导航）
    this.selectedGeneralResult = -1; // 普通导航模式中选中的索引
    this.recentTabs = []; // 最近访问的标签页
    this.recentGroups = []; // 最近访问的分组
    this.isComposing = false; // 输入法合成状态标记
    this.availableCommands = [
      { cmd: '@remove', desc: '删除标签页或分组', example: '@remove loading' },
      { cmd: '@group', desc: '快速定位分组，支持检索过滤', example: '@group github' },
      { cmd: '@rename', desc: '重命名标签页标题', example: '@rename 工作文档' },
      { cmd: '@help', desc: '显示帮助信息', example: '@help' }
    ];
    this.init();
  }

  async init() {
    console.log('🚀 增强版标签页管理器初始化...');
    console.log('⏰ 初始化时间:', new Date().toLocaleTimeString());
    
    // 尝试恢复之前的状态
    await this.restoreState();
    
    // 加载最近访问记录
    await this.loadRecentState();
    await this.loadCustomTabNames();
    
    // 绑定事件
    this.bindEvents();
    
    // 设置窗口选择器默认值
    const windowSelect = document.getElementById('windowSelect');
    if (windowSelect) {
      windowSelect.value = this.currentWindow;
    }
    
    // 更新窗口模式提示
    
    // 首先确定当前窗口ID
    await this.getCurrentWindowId();
    
    // 加载标签页
    await this.loadTabs();
    this.filterTabs();
    
    // 显示当前状态信息
    console.log('📊 初始化后的状态:', {
      commandMode: this.commandMode,
      interactiveMode: this.interactiveMode,
      currentCommand: this.currentCommand,
      currentLevel: this.currentLevel,
      selectedGroup: this.selectedGroup,
      selectedTab: this.selectedTab,
      currentWindow: this.currentWindow,
      previewedCount: this.previewedTabs.size,
      tabCount: this.tabs.length
    });
    
    // 如果恢复了命令模式状态，重建界面
    if (this.commandMode && this.interactiveMode) {
      console.log('🔄 检测到命令模式状态，开始重建界面');
      // 显示恢复提示
      this.showStatusMessage('🔄 正在恢复之前的状态...', 'info', 2000);
      await this.rebuildInteractiveMode();
    } else {
      console.log('📄 显示普通标签页界面');
      // 启用普通导航模式
      this.generalNavMode = true;
      this.selectedGeneralResult = 0;
      this.renderTabs();
      
      // 检查是否是首次使用，如果是则显示帮助
      this.checkFirstTimeUse();
      
      // 初始化窗口信息显示
      this.updateWindowInfo();
    }
    
    // 绑定窗口关闭前的事件
    this.bindBeforeUnload();
    
    // 聚焦搜索框
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
      searchInput.focus();
    }
    
    console.log('✅ 增强版标签页管理器初始化完成');
  }

  // 绑定窗口关闭前的状态保存
  bindBeforeUnload() {
    // 监听popup窗口即将关闭的事件
    window.addEventListener('beforeunload', () => {
      console.log('🚪 检测到窗口即将关闭');
      if (this.interactiveMode && this.commandMode) {
        console.log('💾 在窗口关闭前保存状态');
        // 使用同步方式尽快保存状态
        this.saveStateSync();
      }
    });

    // 监听页面隐藏事件（更适用于Chrome扩展popup）
    window.addEventListener('pagehide', () => {
      console.log('👋 页面隐藏，保存状态');
      if (this.interactiveMode && this.commandMode) {
        this.saveStateSync();
      }
    });

    // 监听visibilitychange事件
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        console.log('👁️ 页面不可见，保存状态');
        if (this.interactiveMode && this.commandMode) {
          this.saveStateSync();
        }
      }
    });
  }

  bindEvents() {
    // 搜索功能 - 模糊搜索和命令模式
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const value = e.target.value;
        
        // 检查是否为命令模式
        if (value.startsWith('@')) {
          this.commandMode = true;
          this.searchMode = false;
          this.handleCommandInput(value);
        } else {
          this.commandMode = false;
          this.searchMode = value.length > 0; // 有搜索内容时启用搜索模式
          this.generalNavMode = value.length === 0; // 搜索框为空时启用普通导航模式
          
          if (this.searchMode) {
            this.selectedSearchResult = 0; // 默认选中第一个结果
            this.generalNavMode = false;
            this.selectedGeneralResult = -1;
          } else if (this.generalNavMode) {
            // 搜索框清空后重新激活普通导航模式
            this.selectedGeneralResult = Math.min(this.selectedGeneralResult, this.filteredTabs.length - 1);
            if (this.selectedGeneralResult < 0 && this.filteredTabs.length > 0) {
              this.selectedGeneralResult = 0;
            }
            this.selectedSearchResult = -1;
          } else {
            this.selectedSearchResult = -1;
            this.selectedGeneralResult = -1;
          }
          
          this.searchQuery = value.toLowerCase();
          this.filterTabs();
          this.renderTabs();
        }
      });

      // 监听输入法合成状态
      searchInput.addEventListener('compositionstart', () => {
        this.isComposing = true;
      });
      
      searchInput.addEventListener('compositionend', () => {
        this.isComposing = false;
      });

      // 处理键盘导航和命令执行
      searchInput.addEventListener('keydown', (e) => {
        // 允许常见的编辑快捷键通过
        const isEditingShortcut = (
          (e.metaKey || e.ctrlKey) && ['a', 'c', 'v', 'x', 'z', 'y'].includes(e.key.toLowerCase())
        );
        
        if (isEditingShortcut) {
          // 不拦截编辑快捷键，让浏览器处理
          return;
        }
        
        if (this.commandMode) {
          switch (e.key) {
            case 'Enter':
              // 如果正在使用输入法合成，不处理回车键
              if (this.isComposing) {
                return;
              }
              e.preventDefault();
              if (this.interactiveMode) {
                if (this.currentLevel === 'groups') {
                  // 在分组层级，Enter执行分组删除
                  this.executeGroupAction();
                } else {
                  // 在标签页层级，根据命令类型执行不同操作
                  if (this.currentCommand === '@remove') {
                    // 删除命令：直接删除标签页
                    this.executeTabAction();
                  } else {
                    // 其他命令：激活并跳转到标签页
                    this.activateCurrentTab();
                  }
                }
              } else if (this.completionMode && this.selectedSuggestion >= 0) {
                // 应用选中的建议
                this.applySuggestion(this.selectedSuggestion);
              } else {
                // 执行命令
                this.executeCommand(e.target.value);
                e.target.value = '';
              }
              break;
            case ' ': // 空格键处理
              // 只有在交互式选择模式下才拦截空格键，否则允许正常输入
              if (this.interactiveMode && document.activeElement !== searchInput) {
                e.preventDefault();
                if (this.currentLevel === 'groups') {
                  this.executeGroupAction();
                } else {
                  this.executeTabAction();
                }
              }
              // 如果搜索框有焦点，允许正常输入空格
              break;
            case 'ArrowDown':
              e.preventDefault();
              if (this.interactiveMode) {
                this.navigateInteractiveDown();
              } else if (this.completionMode && this.suggestions.length > 0) {
                this.selectedSuggestion = Math.min(this.selectedSuggestion + 1, this.suggestions.length - 1);
                this.highlightSuggestion();
              }
              break;
            case 'ArrowUp':
              e.preventDefault();
              if (this.interactiveMode) {
                this.navigateInteractiveUp();
              } else if (this.completionMode && this.suggestions.length > 0) {
                this.selectedSuggestion = Math.max(this.selectedSuggestion - 1, 0);
                this.highlightSuggestion();
              }
              break;
            case 'ArrowRight':
              // 在交互模式下才拦截右箭头
              if (this.interactiveMode && this.currentLevel === 'groups') {
                e.preventDefault();
                this.enterGroup();
              }
              break;
            case 'ArrowLeft':
              // 在交互模式下才拦截左箭头
              if (this.interactiveMode && this.currentLevel === 'tabs') {
                e.preventDefault();
                this.exitGroup();
              }
              break;
            case 'Escape':
              e.preventDefault();
              this.exitCommandMode();
              break;
            case 'a':
            case 'A':
              // 只在交互模式且不是编辑快捷键时拦截A键
              if (this.interactiveMode && this.currentLevel === 'tabs' && !e.metaKey && !e.ctrlKey) {
                e.preventDefault();
                this.activateCurrentTab();
              }
              break;
            case 'Tab':
              e.preventDefault();
              if (this.completionMode && this.selectedSuggestion >= 0) {
                this.applySuggestion(this.selectedSuggestion);
              }
              break;
          }
        } else if (this.searchMode) {
          // 搜索模式键盘导航
          switch (e.key) {
            case 'Enter':
              // 如果正在使用输入法合成，不处理回车键
              if (this.isComposing) {
                return;
              }
              e.preventDefault();
              {
                // 普通视图激活标签页
                if (this.selectedSearchResult >= 0 && this.selectedSearchResult < this.filteredTabs.length) {
                  this.activateTab(this.filteredTabs[this.selectedSearchResult].id);
                }
              }
              break;
            case 'ArrowDown':
              e.preventDefault();
              {
                if (this.filteredTabs.length > 0) {
                  this.selectedSearchResult = Math.min(this.selectedSearchResult + 1, this.filteredTabs.length - 1);
                  this.renderTabs();
                }
              }
              break;
            case 'ArrowUp':
              e.preventDefault();
              {
                if (this.filteredTabs.length > 0) {
                  this.selectedSearchResult = Math.max(this.selectedSearchResult - 1, 0);
                  this.renderTabs();
                }
              }
              break;
            case 'ArrowRight':
              break;
            case 'Escape':
              e.preventDefault();
              // 如果搜索框有内容，先清空搜索框
              if (e.target.value) {
                e.target.value = '';
                this.searchMode = false;
                this.selectedSearchResult = -1;
                this.searchQuery = '';
                this.generalNavMode = true;
                this.selectedGeneralResult = 0;
                this.filterTabs();
                this.renderTabs();
              } else if (this.currentFilter) {
                // 如果搜索框为空但有过滤条件，清除过滤条件
                this.clearGroupFilter();
              }
              break;
          }
        } else if (this.generalNavMode) {
          // 普通导航模式（搜索框为空时的键盘导航）
          switch (e.key) {
            case 'Enter':
              // 如果正在使用输入法合成，不处理回车键
              if (this.isComposing) {
                return;
              }
              e.preventDefault();
              if (this.selectedGeneralResult >= 0 && this.selectedGeneralResult < this.filteredTabs.length) {
                this.activateTab(this.filteredTabs[this.selectedGeneralResult].id);
              }
              break;
            case 'ArrowDown':
              e.preventDefault();
              if (this.filteredTabs.length > 0) {
                this.selectedGeneralResult = Math.min(this.selectedGeneralResult + 1, this.filteredTabs.length - 1);
                this.renderTabs();
              }
              break;
            case 'ArrowUp':
              e.preventDefault();
              if (this.filteredTabs.length > 0) {
                this.selectedGeneralResult = Math.max(this.selectedGeneralResult - 1, 0);
                this.renderTabs();
              }
              break;
            case 'Escape':
              e.preventDefault();
              // 如果当前有过滤条件，先清除过滤条件
              if (this.currentFilter) {
                this.clearGroupFilter();
              } else {
                // 否则退出普通导航模式
                this.generalNavMode = false;
                this.selectedGeneralResult = -1;
                this.renderTabs();
              }
              break;
            case 'Delete':
              // 只拦截单独的Delete键，不拦截Backspace（允许输入框编辑）
              e.preventDefault();
              if (this.selectedGeneralResult >= 0 && this.selectedGeneralResult < this.filteredTabs.length) {
                this.closeTab(this.filteredTabs[this.selectedGeneralResult].id);
              }
              break;
          }
        }
      });
    }


    // 窗口选择切换
    const windowSelect = document.getElementById('windowSelect');
    if (windowSelect) {
      windowSelect.addEventListener('change', async (e) => {
        this.currentWindow = e.target.value;
        console.log(`🪟 切换到: ${this.currentWindow === 'current' ? '当前窗口' : '所有窗口'}`);
        
        // 显示/隐藏窗口模式提示
        this.updateWindowInfo();
        
        // 重新加载标签页
        await this.loadTabs();
        this.filterTabs();
        this.renderTabs();
        
        // 保存窗口选择偏好
        this.saveWindowPreference();
      });
    }

    // 批量删除按钮
    const batchDeleteBtn = document.getElementById('batchDeleteBtn');
    if (batchDeleteBtn) {
      batchDeleteBtn.addEventListener('click', () => {
        this.showBatchDeleteOptions();
      });
    }

    // 帮助按钮
    const helpBtn = document.getElementById('helpBtn');
    if (helpBtn) {
      helpBtn.addEventListener('click', () => {
        this.showCommandHelp(true); // 显示详细帮助
      });
    }

  }

  async loadTabs() {
    try {
      console.log('🔄 加载标签页...');
      
      // 总是加载所有标签页，但根据窗口设置进行过滤显示
      this.allTabs = await chrome.tabs.query({});
      console.log(`✅ 成功加载所有标签页 ${this.allTabs.length} 个`);
      
      // 根据窗口过滤设置筛选要显示的标签页
      if (this.currentWindow === 'current') {
        // 只显示当前窗口的标签页
        const currentWindow = await chrome.windows.getCurrent();
        this._currentWindowId = currentWindow.id; // 更新缓存
        this.tabs = this.allTabs.filter(tab => tab.windowId === currentWindow.id);
        console.log(`🪟 当前窗口模式：显示 ${this.tabs.length} 个标签页`);
      } else {
        // 显示所有窗口的标签页
        this.tabs = [...this.allTabs];
        console.log('🌐 所有窗口模式：显示所有标签页');
      }
      
      // 按域名分组
      this.groupTabsByDomain();
      
      // 更新动态筛选选项
      this.updateFilterOptions();
      
      // 更新统计
      const totalTabsElement = document.getElementById('totalTabs');
      if (totalTabsElement) {
        totalTabsElement.textContent = this.tabs.length;
      }
      
    } catch (error) {
      console.error('❌ 加载标签页失败:', error);
      this.tabs = [];
      this.allTabs = [];
    }
  }

  groupTabsByDomain() {
    this.groupedTabs = {};
    
    this.tabs.forEach(tab => {
      const domain = this.extractDomain(tab.url);
      if (!this.groupedTabs[domain]) {
        this.groupedTabs[domain] = [];
      }
      this.groupedTabs[domain].push(tab);
    });

    // 按标签页数量排序
    const sortedEntries = Object.entries(this.groupedTabs)
      .sort((a, b) => b[1].length - a[1].length);
    
    this.groupedTabs = Object.fromEntries(sortedEntries);
  }

  extractDomain(url) {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname || '未知网站';
    } catch {
      return '未知网站';
    }
  }

  // 模糊搜索算法
  fuzzyMatch(text, query) {
    if (!query) return true;
    
    text = text.toLowerCase();
    query = query.toLowerCase();
    
    // 直接包含匹配
    if (text.includes(query)) return true;
    
    // 模糊匹配 - 检查所有字符是否按顺序存在
    let queryIndex = 0;
    for (let i = 0; i < text.length && queryIndex < query.length; i++) {
      if (text[i] === query[queryIndex]) {
        queryIndex++;
      }
    }
    
    return queryIndex === query.length;
  }

  filterTabs() {
    // 在搜索模式下，搜索所有标签页；否则只搜索当前显示的标签页
    let sourceTabs = this.searchQuery ? [...this.allTabs] : [...this.tabs];
    
    // 应用搜索过滤
    if (this.searchQuery) {
      sourceTabs = sourceTabs.filter(tab => {
        const customName = this.getCustomTabName(tab.id);
        return this.fuzzyMatch(tab.title, this.searchQuery) ||
               this.fuzzyMatch(tab.url, this.searchQuery) ||
               this.fuzzyMatch(this.extractDomain(tab.url), this.searchQuery) ||
               (customName && this.fuzzyMatch(customName, this.searchQuery));
      });
      
      // 在搜索模式下，如果当前是"当前窗口"模式，优先显示当前窗口的标签页
      if (this.currentWindow === 'current') {
        const currentWindowId = this.getCurrentWindowId();
        sourceTabs.sort((a, b) => {
          const aIsCurrent = a.windowId === currentWindowId;
          const bIsCurrent = b.windowId === currentWindowId;
          
          if (aIsCurrent && !bIsCurrent) return -1;
          if (!aIsCurrent && bIsCurrent) return 1;
          return 0;
        });
      }
    }
    
    // 应用条件过滤
    if (this.currentFilter) {
      sourceTabs = sourceTabs.filter(tab => this.matchesFilter(tab, this.currentFilter));
    }
    
    // 智能排序
    sourceTabs.sort((a, b) => this.compareTabsPriority(a, b));
    
    this.filteredTabs = sourceTabs;
  }
  
  // 检查标签是否匹配过滤条件
  matchesFilter(tab, filter) {
    switch (filter) {
      case 'active': return tab.active;
      case 'audible': return tab.audible;
      case 'muted': return tab.mutedInfo && tab.mutedInfo.muted;
      case 'pinned': return tab.pinned;
      case 'loading': return tab.status === 'loading';
      case 'duplicates': return this.getDuplicateCount(tab.url) > 1;
      case 'system': return tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://');
      case 'secure': return tab.url.startsWith('https://');
      default:
        // 检查是否为域名过滤
        if (filter.startsWith('domain:')) {
          const domain = filter.replace('domain:', '');
          return this.extractDomain(tab.url) === domain;
        }
        return true;
    }
  }
  
  // 智能标签优先级排序（按访问记录优先）
  compareTabsPriority(a, b) {
    // 当前活跃标签优先
    if (a.active && !b.active) return -1;
    if (!a.active && b.active) return 1;
    
    // 按最近访问记录排序（如果有记录的话）
    const aRecentIndex = this.recentTabs.findIndex(recent => recent.id === a.id);
    const bRecentIndex = this.recentTabs.findIndex(recent => recent.id === b.id);
    
    // 如果都有访问记录，按记录顺序排序（越靠前越优先）
    if (aRecentIndex >= 0 && bRecentIndex >= 0) {
      return aRecentIndex - bRecentIndex;
    }
    
    // 有访问记录的优先于没有记录的
    if (aRecentIndex >= 0 && bRecentIndex === -1) return -1;
    if (aRecentIndex === -1 && bRecentIndex >= 0) return 1;
    
    // 都没有访问记录的，按原有逻辑排序
    // 固定标签优先
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    
    // 有音频的标签优先
    if (a.audible && !b.audible) return -1;
    if (!a.audible && b.audible) return 1;
    
    // 最近创建的优先（ID越大越新）
    return b.id - a.id;
  }

  renderTabs() {
    const tabsList = document.getElementById('tabsList');
    if (!tabsList) return;
    
    if (this.filteredTabs.length === 0) {
      if (this.searchQuery) {
        tabsList.innerHTML = `
          <div class="empty-state">
            <div class="icon">🔍</div>
            <div>没有找到匹配的标签页</div>
            <div style="font-size: 11px; margin-top: 4px; opacity: 0.7;">搜索: "${this.searchQuery}"</div>
          </div>
        `;
      } else {
        tabsList.innerHTML = `
          <div class="empty-state">
            <div class="icon">📭</div>
            <div>没有找到标签页</div>
          </div>
        `;
      }
      return;
    }

    // 清空现有内容
    tabsList.innerHTML = '';

    // 始终使用普通列表视图，按最近打开顺序显示
    this.renderAllTabs();
  }

  renderAllTabs() {
    const tabsList = document.getElementById('tabsList');
    
    this.filteredTabs.forEach((tab, index) => {
      const tabElement = this.createTabElement(tab, index);
      tabsList.appendChild(tabElement);
    });
    
    // 键盘导航模式下确保选中项可见
    if (this.searchMode && this.selectedSearchResult >= 0) {
      this.scrollToSearchResult();
    } else if (this.generalNavMode && this.selectedGeneralResult >= 0) {
      this.scrollToGeneralResult();
    }
    
    // 更新窗口信息提示
    this.updateWindowInfo();
  }



  createTabElement(tab, index = -1) {
    const tabElement = document.createElement('div');
    tabElement.className = 'tab-item';
    tabElement.dataset.tabId = tab.id;
    
    // 检查是否为其他窗口的标签页
    // 只有在"所有窗口"模式下才显示跨窗口样式
    const isOtherWindow = this.currentWindow === 'all' && this._currentWindowId && this._currentWindowId !== tab.windowId;
    if (isOtherWindow) {
      tabElement.classList.add('other-window');
    }
    
    // 键盘导航中的选中状态
    const isSearchSelected = this.searchMode && index === this.selectedSearchResult;
    const isGeneralSelected = this.generalNavMode && index === this.selectedGeneralResult;
    const isSelected = isSearchSelected || isGeneralSelected;
    
    if (isSelected) {
      tabElement.style.background = 'rgba(102, 126, 234, 0.15)';
      tabElement.style.border = '2px solid #667eea';
      tabElement.style.boxShadow = '0 2px 8px rgba(102, 126, 234, 0.2)';
    }

    // 创建兜底图标
    const fallbackIcon = this.getFallbackIcon(tab.url);
    const domain = this.extractDomain(tab.url);

    // 创建favicon容器
    const faviconContainer = document.createElement('div');
    faviconContainer.className = 'tab-favicon';
    faviconContainer.style.position = 'relative';

    // 创建兜底图标（始终显示）
    const fallbackDiv = document.createElement('div');
    fallbackDiv.style.cssText = `
      display: flex; 
      width: 16px; height: 16px; 
      background: ${this.getDomainColor(domain)}; 
      color: white; 
      border-radius: 3px; 
      align-items: center; 
      justify-content: center; 
      font-size: 10px; 
      font-weight: bold;
      box-shadow: 0 1px 3px rgba(0,0,0,0.2);
    `;
    fallbackDiv.textContent = fallbackIcon;
    
    // 为ChatGPT添加特殊样式（临时调试）
    if (domain === 'chatgpt.com') {
      fallbackDiv.style.cssText = `
        display: flex; 
        width: 16px; height: 16px; 
        background: #ff6b6b; 
        color: white; 
        border-radius: 3px; 
        align-items: center; 
        justify-content: center; 
        font-size: 10px; 
        font-weight: bold;
        box-shadow: 0 1px 3px rgba(0,0,0,0.2);
        border: 1px solid #ff0000;
      `;
      fallbackDiv.textContent = '🤖';
    }
    
    faviconContainer.appendChild(fallbackDiv);

    // 调试信息
    console.log(`🔍 Favicon调试 - ${domain}:`, {
      url: tab.url,
      favIconUrl: tab.favIconUrl,
      fallbackIcon: fallbackIcon,
      domainColor: this.getDomainColor(domain),
      hasFaviconUrl: !!(tab.favIconUrl && tab.favIconUrl !== '' && !tab.favIconUrl.startsWith('chrome://'))
    });
    
    // 强制显示ChatGPT图标（临时调试）
    if (domain === 'chatgpt.com') {
      console.log('🤖 ChatGPT标签页检测到，强制显示图标');
      console.log('ChatGPT URL:', tab.url);
      console.log('ChatGPT Favicon URL:', tab.favIconUrl);
    }

    // 如果有favicon URL且不是chrome://页面，尝试加载favicon
    if (tab.favIconUrl && tab.favIconUrl !== '' && !tab.favIconUrl.startsWith('chrome://')) {
      const faviconImg = document.createElement('img');
      faviconImg.src = tab.favIconUrl;
      faviconImg.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        width: 16px; 
        height: 16px; 
        border-radius: 3px; 
        object-fit: cover;
        background: #f8f9fa;
        opacity: 0;
        transition: opacity 0.2s ease;
      `;
      faviconImg.alt = '网站图标';
      
      // 设置超时，如果2秒内没有加载完成就放弃
      const timeout = setTimeout(() => {
        console.log(`⏰ Favicon超时 - ${domain}:`, tab.favIconUrl);
        if (faviconImg.parentNode) {
          faviconImg.remove();
        }
        // 确保兜底图标显示
        fallbackDiv.style.display = 'flex';
      }, 2000);

      // 加载成功时的处理
      faviconImg.addEventListener('load', () => {
        console.log(`✅ Favicon加载成功 - ${domain}:`, tab.favIconUrl);
        clearTimeout(timeout);
        faviconImg.style.opacity = '1';
        fallbackDiv.style.display = 'none';
      });

      // 加载失败时的处理
      faviconImg.addEventListener('error', () => {
        console.log(`❌ Favicon加载失败 - ${domain}:`, tab.favIconUrl);
        clearTimeout(timeout);
        if (faviconImg.parentNode) {
          faviconImg.remove();
        }
        // 确保兜底图标显示
        fallbackDiv.style.display = 'flex';
      });

      faviconContainer.appendChild(faviconImg);
    } else {
      console.log(`📋 使用兜底图标 - ${domain}:`, fallbackIcon);
    }

    // 创建内容区域
    const contentDiv = document.createElement('div');
    contentDiv.className = 'tab-content';
    
    // 获取自定义标签名，如果没有则使用原始标题
    const customName = this.getCustomTabName(tab.id);
    const displayTitle = customName || tab.title;
    
    contentDiv.innerHTML = `
      <div class="tab-title">
        ${isOtherWindow ? '<span class="window-indicator">🪟 </span>' : ''}${this.escapeHtml(displayTitle)}
      </div>
      <div class="tab-url">${this.escapeHtml(tab.url)}</div>
      ${customName ? `<div class="tab-original-title" style="font-size: 10px; color: #999; margin-top: 2px;">原始: ${this.escapeHtml(tab.title)}</div>` : ''}
    `;

    // 创建标签信息区域
    const infoDiv = document.createElement('div');
    infoDiv.className = 'tab-info';
    infoDiv.innerHTML = this.getTabInfo(tab);

    // 创建按钮区域
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'tab-actions';
    const activateButtonText = isOtherWindow ? '🎯 跳转(需切窗口)' : '🎯 跳转';
    const activateButtonTitle = isOtherWindow ? '跳转到此标签页，需要手动切换到对应窗口查看' : '跳转到此标签页';
    
    actionsDiv.innerHTML = `
      <button class="btn activate" data-tab-id="${tab.id}" title="${activateButtonTitle}">${activateButtonText}</button>
      <button class="btn edit-name" data-tab-id="${tab.id}" title="修改页面标题或设置自定义名称">✏️ 重命名</button>
      <button class="btn close" data-tab-id="${tab.id}">❌ 关闭</button>
      ${isSelected ? '<div style="color: #667eea; font-size: 14px; margin-left: 8px;">👈</div>' : ''}
    `;

    // 组装元素
    tabElement.appendChild(faviconContainer);
    tabElement.appendChild(contentDiv);
    tabElement.appendChild(infoDiv);
    tabElement.appendChild(actionsDiv);

    // 绑定按钮事件
    const activateBtn = tabElement.querySelector('.activate');
    const editNameBtn = tabElement.querySelector('.edit-name');
    const closeBtn = tabElement.querySelector('.close');

    if (activateBtn) {
      activateBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        
        // 立即显示加载状态
        activateBtn.textContent = '⏳ 跳转中...';
        activateBtn.disabled = true;
        
        try {
          await this.activateTab(tab.id);
        } finally {
          // 恢复按钮状态（如果还存在的话）
          if (activateBtn.parentNode) {
            activateBtn.textContent = activateButtonText;
            activateBtn.disabled = false;
          }
        }
      });
    }

    if (editNameBtn) {
      editNameBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.editTabName(tab.id);
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.closeTab(tab.id);
      });
    }

    // 点击标签页项目也可以激活
    tabElement.addEventListener('click', async () => {
      await this.activateTab(tab.id);
    });

    return tabElement;
  }

  // 获取域名对应的兜底图标
  getFallbackIcon(url) {
    const domain = this.extractDomain(url);
    
    // 常见网站图标映射
    const iconMap = {
      'github.com': '🐙',
      'google.com': '🔍',
      'baidu.com': '🐻',
      'zhihu.com': '🤔',
      'weibo.com': '📱',
      'taobao.com': '🛍️',
      'jd.com': '🏪',
      'youtube.com': '📺',
      'bilibili.com': '📹',
      'douyin.com': '🎵',
      'wechat.com': '💬',
      'qq.com': '🐧',
      'alipay.com': '💰',
      'chatgpt.com': '🤖',
      'openai.com': '🧠',
      'stackoverflow.com': '💻',
      'reddit.com': '🔴',
      'twitter.com': '🐦',
      'facebook.com': '👥',
      'instagram.com': '📷',
      'linkedin.com': '💼',
      'netflix.com': '🎬',
      'spotify.com': '🎶',
      'amazon.com': '📦',
      'apple.com': '🍎',
      'microsoft.com': '🪟'
    };

    if (iconMap[domain]) {
      return iconMap[domain];
    }

    // 基于域名首字母生成图标
    return domain.charAt(0).toUpperCase();
  }

  // 获取域名对应的颜色
  getDomainColor(domain) {
    const colors = [
      '#667eea', '#764ba2', '#f093fb', '#f5576c', 
      '#4facfe', '#00f2fe', '#ff6b6b', '#4ecdc4', 
      '#45b7d1', '#96ceb4', '#feca57', '#ff9ff3',
      '#54a0ff', '#5f27cd', '#00d2d3', '#ff9f43',
      '#10ac84', '#ee5a24', '#0abde3', '#3867d6'
    ];
    
    // 基于域名生成一致的颜色
    let hash = 0;
    for (let i = 0; i < domain.length; i++) {
      hash = domain.charCodeAt(i) + ((hash << 5) - hash);
    }
    
    return colors[Math.abs(hash) % colors.length];
  }

  getDomainIcon(domain) {
    return this.getFallbackIcon(`https://${domain}`);
  }

  // 获取标签页智能信息
  getTabInfo(tab) {
    const info = [];
    
    // 检查页面状态
    if (tab.status === 'loading') {
      info.push('<span style="color: #f59e0b;">⏳ 加载中</span>');
    }
    
    // 检查是否静音
    if (tab.mutedInfo && tab.mutedInfo.muted) {
      info.push('<span style="color: #ef4444;">🔇 静音</span>');
    }
    
    // 检查是否有音频
    if (tab.audible) {
      info.push('<span style="color: #10b981;">🔊 播放中</span>');
    }
    
    // 检查是否固定
    if (tab.pinned) {
      info.push('<span style="color: #8b5cf6;">📌 已固定</span>');
    }
    
    // 检查是否为活跃标签
    if (tab.active) {
      info.push('<span style="color: #3b82f6;">✨ 当前</span>');
    }
    
    // 检查页面类型
    const pageType = this.getPageType(tab.url);
    if (pageType) {
      info.push(`<span style="color: #6b7280;">${pageType}</span>`);
    }
    
    
    // 计算最后访问时间（简单估算）
    const timeInfo = this.getTimeInfo(tab);
    if (timeInfo) {
      info.push(`<span style="color: #6b7280;">${timeInfo}</span>`);
    }
    
    if (info.length === 0) {
      return '<span style="color: #9ca3af; font-size: 10px;">普通标签页</span>';
    }
    
    return info.join(' · ');
  }
  
  // 获取页面类型
  getPageType(url) {
    if (url.startsWith('chrome://')) return '🛡️ 系统页面';
    if (url.startsWith('chrome-extension://')) return '🔧 扩展页面';
    if (url.startsWith('file://')) return '📁 本地文件';
    if (url.includes('localhost') || url.includes('127.0.0.1')) return '🏠 本地服务';
    if (url.startsWith('http://')) return '⚠️ 不安全';
    return null;
  }
  
  // 获取重复页面数量
  getDuplicateCount(url) {
    try {
      const domain = new URL(url).hostname;
      return this.tabs.filter(tab => {
        try {
          return new URL(tab.url).hostname === domain;
        } catch {
          return false;
        }
      }).length;
    } catch {
      return 1;
    }
  }
  
  // 获取时间信息（基于标签ID的简单估算）
  getTimeInfo(tab) {
    // Chrome标签ID通常是递增的，较小的ID表示较早打开
    const avgId = this.tabs.reduce((sum, t) => sum + t.id, 0) / this.tabs.length;
    if (tab.id < avgId * 0.3) {
      return '🕐 很久前';
    } else if (tab.id < avgId * 0.7) {
      return '🕑 较早';
    }
    return null; // 最近的不显示
  }

  // 处理命令输入
  handleCommandInput(input) {
    const tabsList = document.getElementById('tabsList');
    if (!tabsList) return;

    this.selectedSuggestion = -1;

    if (input === '@') {
      // 显示可用命令列表
      this.completionMode = false;
      this.showCommandHelp();
    } else if (input === '@help') {
      // 显示详细帮助
      this.completionMode = false;
      this.showCommandHelp(true);
    } else if (this.isInteractiveCommand(input)) {
      // 显示交互式选择界面
      this.completionMode = true;
      this.showInteractiveSelection(input);
    } else if (this.needsAutoComplete(input)) {
      // 显示自动补全建议
      this.completionMode = true;
      this.showAutoComplete(input);
    } else {
      // 显示命令预览
      this.completionMode = false;
      this.showCommandPreview(input);
    }
  }

  // 判断是否为交互式命令
  isInteractiveCommand(input) {
    const parts = input.split(' ');
    const interactiveCommands = ['@remove', '@close', '@mute', '@pin', '@group', '@test'];
    
    // 检查命令本身
    if (!interactiveCommands.includes(parts[0])) {
      return false;
    }
    
    // 如果只有命令没有参数，或者命令后面只有空格
    if (parts.length === 1 || (parts.length === 2 && parts[1] === '')) {
      return true;
    }
    
    // 如果有参数，检查是否有有效的匹配结果
    if (parts.length === 2) {
      const command = parts[0];
      const args = parts[1];
      
      // 预定义条件直接进入交互模式
      const predefinedConditions = ['current', 'loading', 'audible', 'muted', 'pinned', 'duplicates', 'system'];
      if (predefinedConditions.includes(args)) {
        return true;
      }
      
      // 域名过滤直接进入交互模式
      if (args.startsWith('domain:')) {
        return true;
      }
      
      // 对于其他参数，检查是否有匹配结果
      if (command !== '@group') {
        const matchedTabs = this.getTargetTabs(args);
        return matchedTabs.length > 0;
      }
      
      // 对于 @group 命令，检查是否有匹配的域名
      if (command === '@group') {
        const matchingDomains = Object.keys(this.groupedTabs).filter(domain => 
          domain.toLowerCase().includes(args.toLowerCase())
        );
        return matchingDomains.length > 0;
      }
    }
    
    return false;
  }

  // 显示交互式选择界面
  showInteractiveSelection(input) {
    const command = input.trim();
    const parts = command.split(' ');
    this.currentCommand = parts[0]; // 只保存命令部分
    this.currentArgs = parts.length > 1 ? parts[1] : ''; // 保存参数部分
    this.interactiveMode = true;
    
    if (parts[0] === '@group') {
      // @group命令从分组级别开始
      this.currentLevel = 'groups';
      this.selectedGroup = 0;
      this.selectedTab = 0;
    } else if (parts[0] === '@test') {
      // @test命令用于测试状态保存和恢复
      this.currentLevel = 'groups';
      this.selectedGroup = 0;
      this.selectedTab = 0;
    } else if (parts[0] === '@remove' || parts[0] === '@close') {
      // @remove和@close命令默认进入tabs层级，选择第一个标签页
      this.currentLevel = 'tabs';
      this.selectedGroup = 0;
      this.selectedTab = 0;
    } else {
      // 其他命令显示完整的分组和标签页层级
      this.currentLevel = 'groups';
      this.selectedGroup = 0;
      this.selectedTab = 0;
    }

    // 构建分组列表（会根据参数过滤）
    this.buildGroupList();
    
    this.renderInteractiveView();
  }

  // 构建分组列表
  buildGroupList() {
    let filteredGroupedTabs = { ...this.groupedTabs };
    
    // 如果有参数，根据参数过滤标签页
    if (this.currentArgs) {
      filteredGroupedTabs = {};
      
      // 获取匹配的标签页
      let matchedTabs = [];
      if (this.currentCommand === '@group') {
        // @group命令，可以按域名过滤，也可以按标签页内容过滤
        Object.entries(this.groupedTabs).forEach(([domain, tabs]) => {
          // 检查域名是否匹配
          if (domain.toLowerCase().includes(this.currentArgs.toLowerCase())) {
            filteredGroupedTabs[domain] = tabs;
          } else {
            // 检查该分组下的标签页是否有匹配的
            const matchingTabs = tabs.filter(tab => 
              tab.title.toLowerCase().includes(this.currentArgs.toLowerCase()) ||
              tab.url.toLowerCase().includes(this.currentArgs.toLowerCase())
            );
            if (matchingTabs.length > 0) {
              filteredGroupedTabs[domain] = matchingTabs;
            }
          }
        });
      } else {
        // 其他命令，先获取匹配的标签页，然后按域名分组
        matchedTabs = this.getTargetTabs(this.currentArgs);
        
        // 重新按域名分组匹配的标签页
        matchedTabs.forEach(tab => {
          const domain = this.extractDomain(tab.url);
          if (!filteredGroupedTabs[domain]) {
            filteredGroupedTabs[domain] = [];
          }
          filteredGroupedTabs[domain].push(tab);
        });
      }
    }
    
    this.groupList = Object.entries(filteredGroupedTabs)
      .sort((a, b) => b[1].length - a[1].length)
      .map(([domain, tabs]) => ({
        domain,
        tabs,
        count: tabs.length
      }));
  }

  // 渲染交互式视图
  renderInteractiveView() {
    const tabsList = document.getElementById('tabsList');
    const actionText = this.getActionText(this.currentCommand);
    
    // 显示过滤条件信息
    const filterInfo = this.currentArgs ? ` (过滤: ${this.currentArgs})` : '';
    const totalCount = this.groupList.reduce((sum, group) => sum + group.count, 0);
    
    let html = `
      <div style="padding: 12px 16px; border-bottom: 1px solid rgba(255, 255, 255, 0.3); background: linear-gradient(45deg, rgba(102, 126, 234, 0.1), rgba(118, 75, 162, 0.1));">
        <div style="font-size: 14px; font-weight: bold; color: #2d3748; margin-bottom: 4px;">
          🎯 选择要${actionText}的标签页${filterInfo}
        </div>
        ${this.currentArgs ? `<div style="font-size: 11px; color: #667eea; margin-bottom: 4px;">找到 ${totalCount} 个匹配的标签页</div>` : ''}
        <div style="font-size: 11px; color: #718096;">
          ${this.currentLevel === 'groups' ? 
            (this.currentCommand === '@test' ?
              '↑↓ 选择分组 • Enter 开始测试 • Esc 取消' :
              '↑↓ 选择分组 • → 进入分组 • Enter/Space 执行操作 • Esc 取消'
            ) : 
            (this.currentCommand === '@remove' || this.currentCommand === '@close' ?
              '↑↓ 选择标签页 • Enter 删除 • A 激活跳转 • ← 返回分组 • Esc 取消' :
              '↑↓ 选择标签页 • Enter 激活跳转 • ← 返回分组 • Esc 取消'
            )
          }
        </div>
        ${this.currentLevel === 'tabs' ? `
          <div style="font-size: 12px; color: #667eea; margin-top: 4px;">
            📁 当前分组: ${this.groupList[this.selectedGroup].domain}
          </div>
        ` : ''}
      </div>
    `;

    if (this.currentLevel === 'groups') {
      // 显示分组视图
      this.groupList.forEach((group, index) => {
        const isSelected = index === this.selectedGroup;
        
        html += `
          <div class="interactive-group" data-group-index="${index}" style="
            margin: 8px 12px 4px 12px;
            padding: 12px 16px;
            background: ${isSelected ? 'rgba(102, 126, 234, 0.15)' : 'rgba(255, 255, 255, 0.9)'};
            border: ${isSelected ? '2px solid #667eea' : '1px solid rgba(255, 255, 255, 0.5)'};
            border-radius: 8px;
            cursor: pointer;
            transition: all 0.2s ease;
            border-left: 4px solid #667eea;
            ${isSelected ? 'box-shadow: 0 4px 12px rgba(102, 126, 234, 0.2);' : ''}
          ">
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <div style="display: flex; align-items: center; gap: 12px;">
                <span style="font-size: 18px;">${this.getDomainIcon(group.domain)}</span>
                <div>
                  <div style="font-weight: 600; color: #2d3748; font-size: 14px;">${group.domain}</div>
                  <div style="font-size: 11px; color: #718096; margin-top: 2px;">点击 → 键进入分组选择</div>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <div style="background: #667eea; color: white; border-radius: 12px; padding: 4px 10px; font-size: 11px; font-weight: 500;">
                  ${group.count} 个标签页
                </div>
                ${isSelected ? '<div style="color: #667eea; font-size: 16px;">👈</div>' : ''}
              </div>
            </div>
          </div>
        `;
      });
    } else {
      // 显示标签页视图
      const currentGroup = this.groupList[this.selectedGroup];
      currentGroup.tabs.forEach((tab, index) => {
        const isSelected = index === this.selectedTab;
        const isPreviewed = this.previewedTabs.has(tab.id);
        
        html += `
          <div class="interactive-tab" data-tab-index="${index}" style="
            margin: 4px 16px;
            padding: 12px 16px;
            background: ${isSelected ? 'rgba(102, 126, 234, 0.1)' : 'rgba(255, 255, 255, 0.8)'};
            border: ${isSelected ? '2px solid #667eea' : '1px solid rgba(255, 255, 255, 0.5)'};
            border-radius: 8px;
            cursor: pointer;
            transition: all 0.2s ease;
            display: flex;
            align-items: center;
            gap: 12px;
            ${isSelected ? 'box-shadow: 0 2px 8px rgba(102, 126, 234, 0.2);' : ''}
            ${isPreviewed ? 'border-left: 4px solid #10b981;' : ''}
          ">
            <span style="font-size: 14px;">${this.getFallbackIcon(tab.url)}</span>
            <div style="flex: 1; min-width: 0;">
              <div style="font-weight: 500; color: #2d3748; font-size: 12px; margin-bottom: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; gap: 6px;">
                ${isPreviewed ? '<span style="color: #10b981; font-size: 10px;">👁️</span>' : ''}
                <span>${this.escapeHtml(tab.title)}</span>
              </div>
              <div style="color: #718096; font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 2px;">
                ${this.escapeHtml(tab.url)}
              </div>
              <div style="font-size: 9px;">
                ${this.getTabInfo(tab)}
                ${isPreviewed ? ' • <span style="color: #10b981;">已预览</span>' : ''}
              </div>
            </div>
            ${isSelected ? '<div style="color: #667eea; font-size: 14px;">👈</div>' : ''}
          </div>
        `;
      });
    }

    tabsList.innerHTML = html;

    // 绑定点击事件
    if (this.currentLevel === 'groups') {
      tabsList.querySelectorAll('.interactive-group').forEach((item, index) => {
        item.addEventListener('click', () => {
          this.selectedGroup = index;
          this.executeGroupAction();
        });
      });
    } else {
      tabsList.querySelectorAll('.interactive-tab').forEach((item, index) => {
        item.addEventListener('click', () => {
          this.selectedTab = index;
          this.executeTabAction();
        });
      });
    }

    // 确保选中项可见
    this.scrollToSelected();
  }

  // 导航函数
  navigateInteractiveDown() {
    if (this.currentLevel === 'groups') {
      this.selectedGroup = Math.min(this.selectedGroup + 1, this.groupList.length - 1);
    } else {
      const currentGroup = this.groupList[this.selectedGroup];
      this.selectedTab = Math.min(this.selectedTab + 1, currentGroup.tabs.length - 1);
    }
    this.renderInteractiveView();
  }

  navigateInteractiveUp() {
    if (this.currentLevel === 'groups') {
      this.selectedGroup = Math.max(this.selectedGroup - 1, 0);
    } else {
      this.selectedTab = Math.max(this.selectedTab - 1, 0);
    }
    this.renderInteractiveView();
  }

  enterGroup() {
    if (this.currentLevel === 'groups' && this.groupList[this.selectedGroup]) {
      // test命令只在分组级别操作，不进入标签页层级
      if (this.currentCommand === '@test') {
        return;
      }
      
      this.currentLevel = 'tabs';
      this.selectedTab = 0;
      this.renderInteractiveView();
    }
  }

  exitGroup() {
    if (this.currentLevel === 'tabs') {
      this.currentLevel = 'groups';
      this.renderInteractiveView();
    }
  }

  scrollToSelected() {
    const tabsList = document.getElementById('tabsList');
    let selector = '';
    
    if (this.currentLevel === 'groups') {
      selector = `[data-group-index="${this.selectedGroup}"]`;
    } else {
      selector = `[data-tab-index="${this.selectedTab}"]`;
    }
    
    const selectedElement = tabsList.querySelector(selector);
    if (selectedElement) {
      selectedElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  // 搜索结果滚动到选中项
  scrollToSearchResult() {
    const tabsList = document.getElementById('tabsList');
    const tabItems = tabsList.querySelectorAll('.tab-item');
    if (tabItems[this.selectedSearchResult]) {
      tabItems[this.selectedSearchResult].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  // 普通导航结果滚动到选中项
  scrollToGeneralResult() {
    const tabsList = document.getElementById('tabsList');
    const tabItems = tabsList.querySelectorAll('.tab-item');
    if (tabItems[this.selectedGeneralResult]) {
      tabItems[this.selectedGeneralResult].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  // 保存当前状态到Chrome storage
  async saveState() {
    if (!this.interactiveMode) {
      console.log('⚠️ 非交互模式，跳过状态保存');
      return;
    }
    
    const state = {
      commandMode: this.commandMode,
      interactiveMode: this.interactiveMode,
      currentCommand: this.currentCommand,
      currentLevel: this.currentLevel,
      selectedGroup: this.selectedGroup,
      selectedTab: this.selectedTab,
      previewedTabs: Array.from(this.previewedTabs),
      currentWindow: this.currentWindow,
      searchInput: document.getElementById('searchInput')?.value || '',
      timestamp: Date.now()
    };
    
    try {
      await chrome.storage.local.set({ 'tabManagerState': state });
      
      console.log('💾 已保存命令模式状态:', {
        command: state.currentCommand,
        level: state.currentLevel,
        group: state.selectedGroup,
        tab: state.selectedTab,
        previewedCount: state.previewedTabs.length,
        timestamp: new Date(state.timestamp).toLocaleTimeString()
      });
      
      // 验证保存是否成功
      const result = await chrome.storage.local.get(['tabManagerState']);
      if (result.tabManagerState) {
        console.log('✅ Chrome storage状态保存验证成功');
      } else {
        console.error('❌ Chrome storage状态保存验证失败');
      }
      
    } catch (error) {
      console.error('❌ 保存状态到Chrome storage失败:', error);
    }
  }

  // 同步方式保存状态（用于窗口关闭前的紧急保存）
  saveStateSync() {
    if (!this.interactiveMode) {
      console.log('⚠️ 非交互模式，跳过状态保存');
      return;
    }
    
    const state = {
      commandMode: this.commandMode,
      interactiveMode: this.interactiveMode,
      currentCommand: this.currentCommand,
      currentLevel: this.currentLevel,
      selectedGroup: this.selectedGroup,
      selectedTab: this.selectedTab,
      previewedTabs: Array.from(this.previewedTabs),
      currentWindow: this.currentWindow,
      searchInput: document.getElementById('searchInput')?.value || '',
      timestamp: Date.now()
    };
    
    console.log('💾 准备同步保存状态:', state);
    
    try {
      // 使用同步方式保存到chrome.storage（虽然API本身是异步的，但不等待结果）
      chrome.storage.local.set({ 'tabManagerState': state }).then(() => {
        console.log('✅ Chrome storage同步保存完成');
        // 验证保存
        chrome.storage.local.get(['tabManagerState']).then(result => {
          console.log('🔍 验证Chrome storage保存结果:', result);
        });
      }).catch(error => {
        console.error('❌ Chrome storage同步保存失败:', error);
      });
      
      // 同时保存到localStorage作为备份
      localStorage.setItem('tabManagerState', JSON.stringify(state));
      console.log('💾 localStorage备份保存完成');
      
    } catch (error) {
      console.error('❌ 同步保存状态失败:', error);
    }
  }

  // 从Chrome storage恢复状态
  async restoreState() {
    let state = null;
    
    try {
      console.log('🔄 开始检查状态恢复...');
      
      // 首先尝试从Chrome storage恢复
      const result = await chrome.storage.local.get(['tabManagerState']);
      state = result.tabManagerState;
      
      // 如果Chrome storage没有，尝试从localStorage恢复
      if (!state) {
        console.log('💡 Chrome storage未找到状态，尝试localStorage...');
        try {
          const localState = localStorage.getItem('tabManagerState');
          if (localState) {
            state = JSON.parse(localState);
            console.log('📄 从localStorage恢复状态');
          }
        } catch (e) {
          console.error('localStorage解析失败:', e);
        }
      }
      
      if (!state) {
        console.log('💡 未找到任何保存的状态');
        return;
      }
      
      console.log('📄 找到保存的状态，开始解析...');
      
      // 检查状态是否过期（30秒内有效）
      const ageMs = Date.now() - (state.timestamp || 0);
      const maxAgeMs = 30000; // 30秒
      
      console.log(`⏰ 状态年龄: ${ageMs}ms (最大: ${maxAgeMs}ms)`);
      
      if (!state.timestamp || ageMs > maxAgeMs) {
        console.log('⏰ 状态已过期，清除');
        // 清理两个存储位置
        await chrome.storage.local.remove(['tabManagerState']);
        localStorage.removeItem('tabManagerState');
        return;
      }
      
      console.log('✅ 状态有效，开始恢复:', {
        command: state.currentCommand,
        level: state.currentLevel,
        group: state.selectedGroup,
        tab: state.selectedTab,
        previewedCount: state.previewedTabs?.length || 0
      });
      
      // 恢复状态
      this.commandMode = state.commandMode || false;
      this.interactiveMode = state.interactiveMode || false;
      this.currentCommand = state.currentCommand || '';
      this.currentLevel = state.currentLevel || 'groups';
      this.selectedGroup = state.selectedGroup || 0;
      this.selectedTab = state.selectedTab || 0;
      this.currentWindow = state.currentWindow || 'current';
      
      if (state.previewedTabs && Array.isArray(state.previewedTabs)) {
        this.previewedTabs = new Set(state.previewedTabs);
        console.log(`👁️ 恢复了 ${state.previewedTabs.length} 个预览标记`);
      }
      
      // 恢复搜索框内容
      const searchInput = document.getElementById('searchInput');
      if (searchInput && state.searchInput) {
        searchInput.value = state.searchInput;
        console.log('🔍 恢复搜索框内容:', state.searchInput);
      }
      
      console.log('🎉 命令模式状态恢复完成');
      
      // 验证状态是否正确恢复
      console.log('🔍 验证恢复后的状态:', {
        commandMode: this.commandMode,
        interactiveMode: this.interactiveMode,
        currentCommand: this.currentCommand,
        currentLevel: this.currentLevel,
        selectedGroup: this.selectedGroup,
        selectedTab: this.selectedTab,
        currentWindow: this.currentWindow,
        previewedCount: this.previewedTabs.size
      });
      
      // 显示状态恢复的视觉提示
      this.showStatusMessage(`🔄 已恢复命令模式: ${state.currentCommand}`, 'success', 4000);
      
      // 延迟清理状态，确保重建完成
      setTimeout(async () => {
        try {
          await chrome.storage.local.remove(['tabManagerState']);
          localStorage.removeItem('tabManagerState');
          console.log('🧹 状态清理完成');
        } catch (e) {
          console.error('状态清理失败:', e);
        }
      }, 1000);
      
    } catch (error) {
      console.error('❌ 恢复状态失败:', error);
      try {
        await chrome.storage.local.remove(['tabManagerState']);
        localStorage.removeItem('tabManagerState');
      } catch (e) {
        console.error('清理状态失败:', e);
      }
    }
  }

  // 重建交互式模式界面
  async rebuildInteractiveMode() {
    if (!this.currentCommand) {
      console.log('⚠️ 没有当前命令，跳过重建');
      return;
    }
    
    try {
      console.log(`🔧 开始重建交互式模式: ${this.currentCommand}`);
      console.log('🔍 重建前的状态检查:', {
        commandMode: this.commandMode,
        interactiveMode: this.interactiveMode,
        currentCommand: this.currentCommand,
        currentLevel: this.currentLevel,
        selectedGroup: this.selectedGroup,
        selectedTab: this.selectedTab,
        tabsLength: this.tabs.length
      });
      
      // 确保标签页数据已加载
      if (!this.tabs || this.tabs.length === 0) {
        console.log('⚠️ 标签页数据未加载，重新加载...');
        await this.loadTabs();
        this.filterTabs();
      }
      
      // 构建分组列表
      this.buildGroupList();
      console.log(`📊 构建了 ${this.groupList.length} 个分组`);
      
      // 确保选中的索引在有效范围内
      if (this.selectedGroup >= this.groupList.length) {
        const oldGroup = this.selectedGroup;
        this.selectedGroup = Math.max(0, this.groupList.length - 1);
        console.log(`⚠️ 分组索引超出范围，从 ${oldGroup} 调整为 ${this.selectedGroup}`);
      }
      
      if (this.currentLevel === 'tabs' && this.selectedGroup >= 0) {
        const currentGroup = this.groupList[this.selectedGroup];
        if (currentGroup && this.selectedTab >= currentGroup.tabs.length) {
          const oldTab = this.selectedTab;
          this.selectedTab = Math.max(0, currentGroup.tabs.length - 1);
          console.log(`⚠️ 标签页索引超出范围，从 ${oldTab} 调整为 ${this.selectedTab}`);
        }
      }
      
      // 渲染交互式界面
      console.log('🎨 开始渲染交互式界面...');
      this.renderInteractiveView();
      
      console.log(`✅ 交互式模式重建完成:`, {
        command: this.currentCommand,
        level: this.currentLevel,
        selectedGroup: this.selectedGroup,
        selectedTab: this.selectedTab,
        groupCount: this.groupList.length,
        previewedCount: this.previewedTabs.size
      });
      
    } catch (error) {
      console.error('❌ 重建交互式模式失败:', error);
      // 如果重建失败，清理状态并显示普通界面
      this.showStatusMessage('界面重建失败，已重置', 'error');
      this.exitCommandMode();
    }
  }


  // 激活当前标签页（会关闭弹框，但会保存状态）
  async activateCurrentTab() {
    if (this.selectedGroup < 0 || this.selectedGroup >= this.groupList.length) return;
    
    const group = this.groupList[this.selectedGroup];
    if (this.selectedTab < 0 || this.selectedTab >= group.tabs.length) return;
    
    const tab = group.tabs[this.selectedTab];
    
    try {
      console.log(`🎯 即将激活标签页: ${tab.title}`);
      console.log('📊 当前状态:', {
        commandMode: this.commandMode,
        interactiveMode: this.interactiveMode,
        currentCommand: this.currentCommand,
        currentLevel: this.currentLevel,
        selectedGroup: this.selectedGroup,
        selectedTab: this.selectedTab,
        previewedCount: this.previewedTabs.size
      });
      
      // 标记为已预览
      this.previewedTabs.add(tab.id);
      
      // 保存最近访问的标签页和分组
      this.saveRecentTab(tab);
      this.saveRecentGroup(group.domain);
      
      // 保存当前视图状态
      this.saveViewState();
      
      // 强制同步保存状态（多重保险）
      this.saveStateSync(); // 立即同步保存
      await this.saveState(); // 异步保存作为备份
      
      console.log('💾 状态已保存（同步+异步），准备激活标签页');
      
      // 显示状态保存的视觉提示
      this.showStatusMessage('💾 已保存状态，即将激活标签页\n（弹框会关闭，按 Ctrl+Shift+S 可恢复状态）', 'info', 4000);
      
      // 重新渲染以显示查看标记
      this.renderInteractiveView();
      
      // 确保状态保存完成后再激活标签页
      await new Promise(resolve => setTimeout(resolve, 300));
      
      // 激活标签页（让用户看到内容，popup会关闭）
      console.log('🚀 准备激活标签页...');
      await chrome.tabs.update(tab.id, { active: true });
      console.log('✅ 标签页已激活，popup即将关闭');
      
    } catch (error) {
      console.error('❌ 激活标签页过程失败:', error);
      this.showStatusMessage('激活失败: ' + error.message, 'error');
    }
  }


  // 获取操作文本
  getActionText(command) {
    switch (command) {
      case '@remove':
      case '@close':
        return '删除';
      case '@mute':
        return '静音';
      case '@pin':
        return '固定';
      case '@group':
        return '定位到';
      case '@test':
        return '测试状态保存';
      default:
        return '操作';
    }
  }

  // 执行分组操作
  async executeGroupAction() {
    if (this.selectedGroup < 0 || this.selectedGroup >= this.groupList.length) return;
    
    const group = this.groupList[this.selectedGroup];
    
    // 如果是group命令，直接跳转到分组视图
    if (this.currentCommand === '@group') {
      this.executeGroupCommand(group);
      return;
    }
    
    // 如果是test命令，进行状态测试
    if (this.currentCommand === '@test') {
      this.executeTestCommand();
      return;
    }
    
    const actionText = this.getActionText(this.currentCommand);
    const confirmMessage = `确定要${actionText} "${group.domain}" 分组的所有标签页吗？\n共 ${group.count} 个标签页`;

    const confirmed = confirm(confirmMessage);
    if (!confirmed) return;

    try {
      await this.performAction(group.tabs);
      
      // 刷新并退出命令模式
      this.exitCommandMode();
      await this.loadTabs();
      this.filterTabs();
      this.renderTabs();

    } catch (error) {
      console.error('操作失败:', error);
      alert('操作失败，请重试');
    }
  }

  // 执行测试命令 - 测试状态保存和恢复
  async executeTestCommand() {
    console.log('🧪 开始执行状态保存测试');
    
    try {
      // 显示测试说明
      const testMessage = `🧪 状态保存测试说明：
      
1. 这将保存当前状态并激活一个标签页
2. 弹框会关闭（Chrome扩展的正常行为）
3. 请按 Ctrl+Shift+S 重新打开扩展
4. 如果功能正常，会恢复到这个测试界面

⚠️ 重要：Chrome扩展popup在激活其他标签页时会自动关闭，
这是Chrome的设计，无法改变。但状态会被保存。

点击确定开始测试...`;

      const confirmed = confirm(testMessage);
      if (!confirmed) return;

      // 选择第一个可用的标签页进行测试
      if (this.tabs.length === 0) {
        alert('没有找到可测试的标签页');
        return;
      }

      const testTab = this.tabs[0];
      console.log('🎯 测试用标签页:', testTab.title);

      // 强制保存当前测试状态
      this.previewedTabs.add(testTab.id);
      
      console.log('💾 测试：强制保存状态');
      this.saveStateSync();
      await this.saveState();
      
      // 显示测试进度
      this.showStatusMessage('🧪 测试状态已保存，即将激活标签页\n（请按 Ctrl+Shift+S 重新打开验证状态恢复）', 'info', 5000);
      
      // 等待保存完成
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // 激活测试标签页
      await chrome.tabs.update(testTab.id, { active: true });
      console.log('✅ 测试标签页已激活，popup即将关闭');
      
    } catch (error) {
      console.error('❌ 测试执行失败:', error);
      alert('测试执行失败: ' + error.message);
    }
  }

  // 执行group操作 - 跳转到指定分组的视图
  executeGroupCommand(group) {
    console.log(`🎯 跳转到分组: ${group.domain}`);
    
    try {
      // 退出命令模式
      this.exitCommandMode();
      
      
      // 设置域名过滤
      const filterSelect = document.getElementById('filterSelect');
      if (filterSelect) {
        filterSelect.value = `domain:${group.domain}`;
        this.currentFilter = `domain:${group.domain}`;
      }
      
      // 启用普通导航模式以支持键盘导航
      this.searchMode = false;
      this.generalNavMode = true;
      this.selectedGeneralResult = 0;
      this.selectedSearchResult = -1;
      
      // 重新过滤和渲染
      this.filterTabs();
      this.renderTabs();
      
      // 保存最近访问的分组
      this.saveRecentGroup(group.domain);
      
      // 显示成功消息，包含退出提示
      this.showStatusMessage(`🎯 已定位到分组: ${group.domain} (${group.count}个标签页) • 按 Esc 退出分组`, 'success', 4000);
      
      console.log(`✅ 成功跳转到分组: ${group.domain}`);
      
    } catch (error) {
      console.error('跳转到分组失败:', error);
      this.showStatusMessage('定位分组失败', 'error');
    }
  }

  // 导航到指定分组 - 点击定位按钮时调用
  navigateToGroup(domain, tabs) {
    console.log(`🎯 导航到分组: ${domain}`);
    
    try {
      
      // 设置域名过滤以只显示该分组
      const filterSelect = document.getElementById('filterSelect');
      if (filterSelect) {
        filterSelect.value = `domain:${domain}`;
        this.currentFilter = `domain:${domain}`;
      }
      
      // 清空搜索框
      const searchInput = document.getElementById('searchInput');
      if (searchInput) {
        searchInput.value = '';
        this.searchQuery = '';
      }
      
      // 启用普通导航模式以支持键盘导航
      this.searchMode = false;
      this.generalNavMode = true;
      this.selectedGeneralResult = 0;
      this.selectedSearchResult = -1;
      
      // 重新过滤和渲染
      this.filterTabs();
      this.renderTabs();
      
      // 保存最近访问的分组
      this.saveRecentGroup(domain);
      
      // 滚动到对应分组
      setTimeout(() => {
        this.scrollToGroup(domain);
      }, 100);
      
      // 显示成功消息，包含退出提示
      this.showStatusMessage(`🎯 已定位到分组: ${domain} (${tabs.length}个标签页) • 按 Esc 退出分组`, 'success', 4000);
      
    } catch (error) {
      console.error('导航到分组失败:', error);
      this.showStatusMessage('定位分组失败', 'error');
    }
  }

  // 切换分组内容显示/隐藏
  toggleGroupContent(domain, groupContent) {
    const isVisible = groupContent.style.display !== 'none';
    
    if (isVisible) {
      // 隐藏分组内容
      groupContent.style.display = 'none';
      
      // 更新分组标题样式
      const groupHeader = document.querySelector(`[data-group-domain="${domain}"]`);
      if (groupHeader) {
        groupHeader.style.opacity = '0.7';
        const groupName = groupHeader.querySelector('.group-name');
        if (groupName) {
          groupName.innerHTML = `▶ ${this.getDomainIcon(domain)} ${domain}`;
        }
      }
      
      this.showStatusMessage(`📁 已折叠分组: ${domain}`, 'info', 2000);
    } else {
      // 显示分组内容
      groupContent.style.display = 'block';
      
      // 更新分组标题样式
      const groupHeader = document.querySelector(`[data-group-domain="${domain}"]`);
      if (groupHeader) {
        groupHeader.style.opacity = '1';
        const groupName = groupHeader.querySelector('.group-name');
        if (groupName) {
          groupName.innerHTML = `▼ ${this.getDomainIcon(domain)} ${domain}`;
        }
      }
      
      this.showStatusMessage(`📂 已展开分组: ${domain}`, 'info', 2000);
    }
  }

  // 滚动到指定分组
  scrollToGroup(domain) {
    const groupHeader = document.querySelector(`[data-group-domain="${domain}"]`);
    if (groupHeader) {
      groupHeader.scrollIntoView({ 
        behavior: 'smooth', 
        block: 'start',
        inline: 'nearest'
      });
      
      // 高亮显示分组
      groupHeader.style.background = 'rgba(102, 126, 234, 0.2)';
      groupHeader.style.transform = 'scale(1.02)';
      
      setTimeout(() => {
        groupHeader.style.background = '';
        groupHeader.style.transform = '';
      }, 2000);
    }
  }







  // 保存当前视图状态
  saveViewState() {
    const viewState = {
      currentFilter: this.currentFilter,
      currentWindow: this.currentWindow,
      searchQuery: this.searchQuery,
      timestamp: Date.now()
    };
    
    chrome.storage.local.set({ viewState: viewState });
    console.log('💾 已保存视图状态:', viewState);
  }

  // 保存最近访问的标签页
  saveRecentTab(tab) {
    const tabInfo = {
      id: tab.id,
      title: tab.title,
      url: tab.url,
      domain: this.extractDomain(tab.url),
      timestamp: Date.now()
    };
    
    // 移除重复项
    this.recentTabs = this.recentTabs.filter(t => t.id !== tab.id);
    
    // 添加到开头
    this.recentTabs.unshift(tabInfo);
    
    // 限制数量（保留最近20个）
    this.recentTabs = this.recentTabs.slice(0, 20);
    
    // 保存到 storage
    chrome.storage.local.set({ recentTabs: this.recentTabs });
  }


  // 保存最近访问的分组
  saveRecentGroup(domain) {
    const groupInfo = {
      domain,
      timestamp: Date.now()
    };
    
    // 移除重复项
    this.recentGroups = this.recentGroups.filter(g => g.domain !== domain);
    
    // 添加到开头
    this.recentGroups.unshift(groupInfo);
    
    // 限制数量（保留最近10个）
    this.recentGroups = this.recentGroups.slice(0, 10);
    
    // 保存到 storage
    chrome.storage.local.set({ recentGroups: this.recentGroups });
  }

  // 恢复最近状态
  async loadRecentState() {
    try {
      const result = await chrome.storage.local.get(['recentTabs', 'recentGroups', 'windowPreference']);
      this.recentTabs = result.recentTabs || [];
      this.recentGroups = result.recentGroups || [];
      
      // 恢复窗口偏好设置
      if (result.windowPreference) {
        this.currentWindow = result.windowPreference;
        console.log(`🪟 恢复窗口偏好: ${this.currentWindow === 'current' ? '当前窗口' : '所有窗口'}`);
        
        // 更新UI选择
        const windowSelect = document.getElementById('windowSelect');
        if (windowSelect) {
          windowSelect.value = this.currentWindow;
        }
      }
    } catch (error) {
      console.error('加载最近状态失败:', error);
      this.recentTabs = [];
      this.recentGroups = [];
    }
  }

  // 保存窗口偏好
  async saveWindowPreference() {
    try {
      await chrome.storage.local.set({ windowPreference: this.currentWindow });
      console.log(`💾 已保存窗口偏好: ${this.currentWindow}`);
    } catch (error) {
      console.error('保存窗口偏好失败:', error);
    }
  }

  // 更新窗口信息提示
  updateWindowInfo() {
    const windowInfo = document.getElementById('windowInfo');
    if (windowInfo) {
      // 只在正常标签页列表模式下，且是所有窗口模式，且确实有其他窗口标签页时显示
      const isNormalTabList = !this._isInGroupView() && !this._isInBatchDeleteView();
      if (isNormalTabList && this.currentWindow === 'all' && this._hasOtherWindowTabs()) {
        windowInfo.style.visibility = 'visible';
        windowInfo.style.opacity = '1';
      } else {
        windowInfo.style.visibility = 'hidden';
        windowInfo.style.opacity = '0';
      }
    }
  }

  // 检查是否在分组视图中
  _isInGroupView() {
    const groupSelect = document.getElementById('groupSelect');
    return groupSelect && groupSelect.value !== '';
  }

  // 检查是否在批量删除视图中
  _isInBatchDeleteView() {
    const tabsList = document.getElementById('tabsList');
    if (!tabsList) return false;
    // 检查是否包含批量删除的特征元素
    return tabsList.innerHTML.includes('批量删除') || tabsList.innerHTML.includes('🗑️ 批量删除');
  }

  // 检查是否有其他窗口的标签页
  _hasOtherWindowTabs() {
    if (!this._currentWindowId || !this.allTabs) return false;
    return this.allTabs.some(tab => tab.windowId !== this._currentWindowId);
  }

  // 更新窗口模式提示

  // 获取当前窗口ID（缓存版本）
  async getCurrentWindowId() {
    if (!this._currentWindowId) {
      try {
        // 直接通过 Chrome API 获取当前窗口ID，避免依赖 active 标签页状态
        const currentWindow = await chrome.windows.getCurrent();
        this._currentWindowId = currentWindow.id;
        console.log(`🪟 确定当前窗口ID: ${this._currentWindowId}`);
      } catch (error) {
        console.warn('无法获取当前窗口ID，回退到标签页方法');
        // 回退方案：在扩展初始化时找到 active 标签页
        const currentTab = this.allTabs.find(tab => tab.active);
        if (currentTab) {
          this._currentWindowId = currentTab.windowId;
        }
      }
    }
    return this._currentWindowId;
  }

  // 获取自定义标签名
  getCustomTabName(tabId) {
    return this.customTabNames[tabId] || null;
  }

  // 设置自定义标签名
  async setCustomTabName(tabId, customName) {
    if (customName && customName.trim()) {
      this.customTabNames[tabId] = customName.trim();
    } else {
      delete this.customTabNames[tabId];
    }
    
    // 保存到存储
    await this.saveCustomTabNames();
    
    // 重新渲染标签页列表
    this.renderTabs();
  }

  // 保存自定义标签名到存储
  async saveCustomTabNames() {
    try {
      await chrome.storage.local.set({ customTabNames: this.customTabNames });
    } catch (error) {
      console.error('保存自定义标签名失败:', error);
    }
  }

  // 从存储加载自定义标签名
  async loadCustomTabNames() {
    try {
      const result = await chrome.storage.local.get(['customTabNames']);
      if (result.customTabNames) {
        this.customTabNames = result.customTabNames;
      }
    } catch (error) {
      console.error('加载自定义标签名失败:', error);
    }
  }

  // 执行重命名命令
  async executeRenameCommand(args) {
    if (!args || !args.trim()) {
      this.showStatusMessage('❌ 请提供新标题，例如: @rename 工作文档', 'error', 3000);
      return;
    }

    const newTitle = args.trim();
    
    // 获取当前选中的标签页
    let targetTab;
    
    if (this.searchMode && this.selectedSearchResult >= 0 && this.selectedSearchResult < this.filteredTabs.length) {
      targetTab = this.filteredTabs[this.selectedSearchResult];
    } else if (this.generalNavMode && this.selectedGeneralResult >= 0 && this.selectedGeneralResult < this.filteredTabs.length) {
      targetTab = this.filteredTabs[this.selectedGeneralResult];
    } else if (this.filteredTabs.length > 0) {
      // 如果没有选中项，默认选择第一个
      targetTab = this.filteredTabs[0];
    } else {
      this.showStatusMessage('❌ 没有可重命名的标签页', 'error', 3000);
      return;
    }

    try {
      // 通过内容脚本修改页面标题
      let response;
      try {
        response = await chrome.tabs.sendMessage(targetTab.id, {
          action: 'updatePageTitle',
          title: newTitle
        });
      } catch (injectionError) {
        console.log('内容脚本未注入，尝试注入...', injectionError);
        
        // 尝试注入内容脚本
        await chrome.scripting.executeScript({
          target: { tabId: targetTab.id },
          files: ['content.js']
        });
        
        // 等待一小段时间让脚本加载
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // 再次尝试发送消息
        response = await chrome.tabs.sendMessage(targetTab.id, {
          action: 'updatePageTitle',
          title: newTitle
        });
      }
      
      if (response && response.success) {
        this.showStatusMessage(`✅ 已重命名: "${targetTab.title}" -> "${newTitle}"`, 'success', 3000);
        
        // 刷新标签页列表以显示新标题
        await this.loadTabs();
        this.filterTabs();
        this.renderTabs();
      } else {
        throw new Error(response?.error || '修改失败');
      }
    } catch (error) {
      console.error('重命名失败:', error);
      
      // 提供更详细的错误信息
      if (error.message.includes('Could not establish connection')) {
        this.showStatusMessage('❌ 无法连接到页面，请确保页面已完全加载', 'error', 3000);
      } else if (error.message.includes('chrome://')) {
        this.showStatusMessage('❌ 无法修改Chrome内部页面标题', 'error', 3000);
      } else {
        this.showStatusMessage('❌ 重命名失败，可能页面不支持修改', 'error', 3000);
      }
    }
  }

  // 编辑标签名
  async editTabName(tabId) {
    const tab = this.allTabs.find(t => t.id === tabId);
    if (!tab) {
      this.showStatusMessage('未找到指定的标签页', 'error', 3000);
      return;
    }

    // 显示内联编辑界面
    this.showInlineEditor(tabId, tab);
  }

  // 显示内联编辑界面
  showInlineEditor(tabId, tab) {
    const currentCustomName = this.getCustomTabName(tabId);
    const currentName = currentCustomName || tab.title;
    
    // 找到对应的标签页元素
    const tabElement = document.querySelector(`[data-tab-id="${tabId}"]`);
    if (!tabElement) return;
    
    // 创建编辑界面
    const editContainer = document.createElement('div');
    editContainer.className = 'inline-edit-container';
    editContainer.innerHTML = `
      <div class="edit-form">
        <input type="text" 
               class="edit-input" 
               value="${currentName.replace(/"/g, '&quot;')}" 
               placeholder="输入新的名称..."
               maxlength="100">
        <div class="edit-buttons">
          <button class="edit-btn edit-btn-page" title="修改页面标题（浏览器标签页显示）">📄 页面标题</button>
          <button class="edit-btn edit-btn-custom" title="仅在QuickTab中显示">🏷️ 自定义名称</button>
          <button class="edit-btn edit-btn-cancel">❌ 取消</button>
        </div>
        <div class="edit-hint">
          <small>🔸 页面标题：修改浏览器标签页显示的标题</small><br>
          <small>🔸 自定义名称：仅在QuickTab中显示，不影响原页面</small>
        </div>
      </div>
    `;
    
    // 隐藏原有的标签页内容
    const tabContent = tabElement.querySelector('.tab-content');
    tabContent.style.display = 'none';
    
    // 插入编辑界面
    tabElement.appendChild(editContainer);
    
    // 获取输入框并聚焦
    const input = editContainer.querySelector('.edit-input');
    input.focus();
    input.select();
    
    // 绑定事件
    const cleanup = () => {
      editContainer.remove();
      tabContent.style.display = '';
    };
    
    // 取消按钮
    editContainer.querySelector('.edit-btn-cancel').addEventListener('click', cleanup);
    
    // 修改页面标题
    editContainer.querySelector('.edit-btn-page').addEventListener('click', async () => {
      const newTitle = input.value.trim();
      if (newTitle) {
        await this.updatePageTitle(tabId, newTitle);
      }
      cleanup();
    });
    
    // 设置自定义名称
    editContainer.querySelector('.edit-btn-custom').addEventListener('click', async () => {
      const newName = input.value.trim();
      await this.setCustomTabName(tabId, newName);
      
      if (newName) {
        this.showStatusMessage(`✅ 已设置自定义名称: ${newName}`, 'success', 3000);
      } else {
        this.showStatusMessage(`✅ 已删除自定义名称，恢复原始标题`, 'success', 3000);
      }
      
      // 刷新显示
      this.filterTabs();
      this.renderTabs();
      cleanup();
    });
    
    // 键盘快捷键
    input.addEventListener('keydown', async (e) => {
      if (e.key === 'Escape') {
        cleanup();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        // 默认行为：设置自定义名称（更常用）
        const newName = input.value.trim();
        await this.setCustomTabName(tabId, newName);
        
        if (newName) {
          this.showStatusMessage(`✅ 已设置自定义名称: ${newName}`, 'success', 3000);
        } else {
          this.showStatusMessage(`✅ 已删除自定义名称，恢复原始标题`, 'success', 3000);
        }
        
        this.filterTabs();
        this.renderTabs();
        cleanup();
      }
    });
  }

  // 更新页面标题的独立方法
  async updatePageTitle(tabId, newTitle) {
    try {
      // 首先检查内容脚本是否已注入
      let response;
      try {
        response = await chrome.tabs.sendMessage(tabId, {
          action: 'updatePageTitle',
          title: newTitle
        });
      } catch (injectionError) {
        console.log('内容脚本未注入，尝试注入...', injectionError);
        
        // 尝试注入内容脚本
        await chrome.scripting.executeScript({
          target: { tabId: tabId },
          files: ['content.js']
        });
        
        // 等待一小段时间让脚本加载
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // 再次尝试发送消息
        response = await chrome.tabs.sendMessage(tabId, {
          action: 'updatePageTitle',
          title: newTitle
        });
      }
      
      if (response && response.success) {
        this.showStatusMessage(`✅ 已修改页面标题: ${newTitle}`, 'success', 3000);
        
        // 刷新标签页列表以显示新标题
        await this.loadTabs();
        this.filterTabs();
        this.renderTabs();
      } else {
        throw new Error(response?.error || '修改失败');
      }
    } catch (error) {
      console.error('修改页面标题失败:', error);
      
      // 提供更详细的错误信息
      if (error.message.includes('Could not establish connection')) {
        this.showStatusMessage('❌ 无法连接到页面，请确保页面已完全加载', 'error', 3000);
      } else if (error.message.includes('chrome://')) {
        this.showStatusMessage('❌ 无法修改Chrome内部页面标题', 'error', 3000);
      } else {
        this.showStatusMessage('❌ 修改页面标题失败，可能页面不支持修改', 'error', 3000);
      }
    }
  }

  // 清除分组过滤
  clearGroupFilter() {
    console.log('🚪 退出分组过滤');
    
    // 清除过滤条件
    this.currentFilter = '';
    const filterSelect = document.getElementById('filterSelect');
    if (filterSelect) {
      filterSelect.value = '';
    }
    
    
    // 重新过滤和渲染
    this.filterTabs();
    this.renderTabs();
    
    // 保持普通导航模式
    this.generalNavMode = true;
    this.selectedGeneralResult = 0;
    
    // 显示退出消息
    this.showStatusMessage('🚪 已退出分组，显示所有标签页', 'success', 2000);
  }

  // 执行标签页操作
  async executeTabAction() {
    if (this.selectedGroup < 0 || this.selectedGroup >= this.groupList.length) return;
    
    const group = this.groupList[this.selectedGroup];
    if (this.selectedTab < 0 || this.selectedTab >= group.tabs.length) return;
    
    const tab = group.tabs[this.selectedTab];
    const actionText = this.getActionText(this.currentCommand);
    const confirmMessage = `确定要${actionText}这个标签页吗？\n"${tab.title}"`;

    const confirmed = confirm(confirmMessage);
    if (!confirmed) return;

    try {
      await this.performAction([tab]);
      
      // 刷新并退出命令模式
      this.exitCommandMode();
      await this.loadTabs();
      this.filterTabs();
      this.renderTabs();

    } catch (error) {
      console.error('操作失败:', error);
      alert('操作失败，请重试');
    }
  }

  // 执行具体操作
  async performAction(targetTabs) {
    switch (this.currentCommand) {
      case '@remove':
      case '@close':
        const tabIds = targetTabs.map(tab => tab.id);
        await chrome.tabs.remove(tabIds);
        break;
      case '@mute':
        for (const tab of targetTabs) {
          await chrome.tabs.update(tab.id, { muted: true });
        }
        break;
      case '@pin':
        for (const tab of targetTabs) {
          await chrome.tabs.update(tab.id, { pinned: true });
        }
        break;
    }
  }

  // 判断是否需要自动补全
  needsAutoComplete(input) {
    const parts = input.split(' ');
    
    // 命令不完整，显示命令补全
    if (parts.length === 1 && !this.availableCommands.some(cmd => cmd.cmd === parts[0])) {
      return true;
    }
    
    // 对于有参数的命令，检查参数是否为有效的筛选条件
    if (parts.length === 2 && ['@remove', '@close', '@mute', '@pin', '@group'].includes(parts[0])) {
      const command = parts[0];
      const args = parts[1];
      
      // 如果参数是预定义条件，直接进入交互模式
      const predefinedConditions = ['current', 'loading', 'audible', 'muted', 'pinned', 'duplicates', 'system'];
      if (predefinedConditions.includes(args)) {
        return false; // 不需要自动补全，直接显示匹配结果
      }
      
      // 如果参数是域名过滤，也直接进入交互模式
      if (args.startsWith('domain:')) {
        return false;
      }
      
      // 检查是否有匹配的标签页（用于关键词搜索）
      if (command !== '@group') {
        const matchedTabs = this.getTargetTabs(args);
        if (matchedTabs.length > 0) {
          return false; // 有匹配结果，不需要自动补全
        }
      }
      
      // 对于 @group 命令，检查是否有匹配的域名
      if (command === '@group') {
        const matchingDomains = Object.keys(this.groupedTabs).filter(domain => 
          domain.toLowerCase().includes(args.toLowerCase())
        );
        if (matchingDomains.length > 0) {
          return false; // 有匹配的域名，不需要自动补全
        }
      }
      
      // 只有在没有任何匹配时才显示自动补全
      return true;
    }

    return false;
  }

  // 显示自动补全
  showAutoComplete(input) {
    const tabsList = document.getElementById('tabsList');
    const parts = input.split(' ');
    
    this.suggestions = [];
    
    if (parts.length === 1) {
      // 命令补全
      this.suggestions = this.availableCommands
        .filter(cmd => cmd.cmd.startsWith(input.toLowerCase()))
        .map(cmd => ({
          type: 'command',
          text: cmd.cmd,
          description: cmd.desc,
          icon: '⚡'
        }));
    } else if (parts.length === 2) {
      // 参数补全
      this.suggestions = this.getParameterSuggestions(parts[0], parts[1]);
    }

    if (this.suggestions.length === 0) {
      this.completionMode = false;
      this.showCommandPreview(input);
      return;
    }

    // 渲染自动补全界面
    let html = `
      <div style="padding: 12px 16px; border-bottom: 1px solid rgba(255, 255, 255, 0.3);">
        <div style="font-size: 14px; font-weight: bold; color: #2d3748; margin-bottom: 4px;">
          💡 自动补全建议
        </div>
        <div style="font-size: 11px; color: #718096;">
          ↑↓ 选择 • Enter/Tab 应用 • Esc 取消
        </div>
      </div>
    `;

    this.suggestions.forEach((suggestion, index) => {
      const isSelected = index === this.selectedSuggestion;
      html += `
        <div class="suggestion-item" data-index="${index}" style="
          margin: 4px 8px;
          padding: 8px 12px;
          border-radius: 6px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 12px;
          transition: all 0.2s ease;
          background: ${isSelected ? 'rgba(102, 126, 234, 0.15)' : 'rgba(255, 255, 255, 0.8)'};
          border: ${isSelected ? '1px solid #667eea' : '1px solid transparent'};
        ">
          <div style="font-size: 16px;">${suggestion.icon}</div>
          <div style="flex: 1; min-width: 0;">
            <div style="font-weight: 500; color: #2d3748; font-size: 12px; margin-bottom: 2px;">
              ${this.escapeHtml(suggestion.text)}
            </div>
            <div style="color: #718096; font-size: 10px; line-height: 1.3;">
              ${this.escapeHtml(suggestion.description)}
            </div>
            ${suggestion.count ? `<div style="color: #667eea; font-size: 9px; margin-top: 2px;">
              ${suggestion.count} 个标签页
            </div>` : ''}
          </div>
        </div>
      `;
    });

    tabsList.innerHTML = html;

    // 绑定点击事件
    tabsList.querySelectorAll('.suggestion-item').forEach((item, index) => {
      item.addEventListener('click', () => {
        this.applySuggestion(index);
      });
    });
  }

  // 获取参数建议
  getParameterSuggestions(command, partial) {
    const suggestions = [];
    
    // 预定义参数
    const predefinedParams = [
      { text: 'current', desc: '当前活跃标签页', icon: '✨', count: this.tabs.filter(t => t.active).length },
      { text: 'loading', desc: '正在加载的标签页', icon: '⏳', count: this.tabs.filter(t => t.status === 'loading').length },
      { text: 'audible', desc: '有音频的标签页', icon: '🔊', count: this.tabs.filter(t => t.audible).length },
      { text: 'muted', desc: '已静音的标签页', icon: '🔇', count: this.tabs.filter(t => t.mutedInfo && t.mutedInfo.muted).length },
      { text: 'pinned', desc: '已固定的标签页', icon: '📌', count: this.tabs.filter(t => t.pinned).length },
      { text: 'duplicates', desc: '重复页面', icon: '🔄', count: this.tabs.filter(t => this.getDuplicateCount(t.url) > 1).length },
      { text: 'system', desc: '系统页面', icon: '🛡️', count: this.tabs.filter(t => t.url.startsWith('chrome://')).length }
    ];

    // 添加匹配的预定义参数
    predefinedParams.forEach(param => {
      if (param.text.startsWith(partial.toLowerCase()) && param.count > 0) {
        suggestions.push({
          type: 'parameter',
          text: param.text,
          description: param.desc,
          icon: param.icon,
          count: param.count
        });
      }
    });

    // 添加域名建议
    Object.entries(this.groupedTabs)
      .sort((a, b) => b[1].length - a[1].length)
      .forEach(([domain, tabs]) => {
        if (tabs.length > 1) {
          const domainParam = `domain:${domain}`;
          if (domainParam.startsWith(partial.toLowerCase()) || domain.includes(partial.toLowerCase())) {
            suggestions.push({
              type: 'domain',
              text: domainParam,
              description: `${domain} 网站的所有标签页`,
              icon: this.getDomainIcon(domain),
              count: tabs.length
            });
          }
        }
      });

    return suggestions.slice(0, 8); // 限制建议数量
  }

  // 应用建议
  applySuggestion(index) {
    if (index < 0 || index >= this.suggestions.length) return;
    
    const suggestion = this.suggestions[index];
    const searchInput = document.getElementById('searchInput');
    const currentValue = searchInput.value;
    const parts = currentValue.split(' ');
    
    if (parts.length === 1) {
      // 应用命令建议
      searchInput.value = suggestion.text + ' ';
    } else {
      // 应用参数建议
      parts[1] = suggestion.text;
      searchInput.value = parts.join(' ');
    }
    
    // 继续处理输入
    this.handleCommandInput(searchInput.value);
    
    // 聚焦输入框并移到末尾
    searchInput.focus();
    searchInput.setSelectionRange(searchInput.value.length, searchInput.value.length);
  }

  // 高亮建议
  highlightSuggestion() {
    const tabsList = document.getElementById('tabsList');
    const items = tabsList.querySelectorAll('.suggestion-item');
    
    items.forEach((item, index) => {
      const isSelected = index === this.selectedSuggestion;
      item.style.background = isSelected ? 'rgba(102, 126, 234, 0.15)' : 'rgba(255, 255, 255, 0.8)';
      item.style.border = isSelected ? '1px solid #667eea' : '1px solid transparent';
    });
  }


  // 退出命令模式
  exitCommandMode() {
    this.commandMode = false;
    this.completionMode = false;
    this.interactiveMode = false;
    this.selectedSuggestion = -1;
    this.suggestions = [];
    this.interactiveItems = [];
    this.currentCommand = '';
    this.currentLevel = 'groups';
    this.selectedGroup = -1;
    this.selectedTab = -1;
    this.groupList = [];
    this.previewedTabs.clear(); // 清空预览标记
    
    const searchInput = document.getElementById('searchInput');
    searchInput.value = '';
    
    this.searchMode = false;
    this.selectedSearchResult = -1;
    this.generalNavMode = true; // 退出命令模式后启用普通导航
    this.selectedGeneralResult = 0; // 默认选中第一项
    this.searchQuery = '';
    this.filterTabs();
    this.renderTabs();
  }

  // 显示命令帮助
  async showCommandHelp(detailed = false) {
    const tabsList = document.getElementById('tabsList');
    
    // 检查快捷键状态
    const shortcutStatus = await this.checkShortcutStatus();
    
    let html = `
      <div style="padding: 16px; text-align: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; margin: -20px -20px 0 -20px;">
        <div style="font-size: 20px; margin-bottom: 8px;">📚 QuickTab</div>
        <div style="font-size: 12px; opacity: 0.9; margin-bottom: 12px;">
          Professional Tab Management with Smart Commands
        </div>
      </div>
      
      <div style="padding: 16px;">
        <div style="font-size: 14px; font-weight: bold; color: #2d3748; margin-bottom: 12px;">
          🚀 基础使用
        </div>
        <div style="background: #f7fafc; padding: 12px; border-radius: 8px; margin-bottom: 16px; font-size: 12px; line-height: 1.5;">
          • <strong>搜索标签页</strong>：直接输入关键词搜索<br>
          • <strong>键盘导航</strong>：↑↓ 选择，Enter 激活标签页<br>
          • <strong>命令模式</strong>：输入 @ 开始，支持各种快速操作<br>
          • <strong>窗口过滤</strong>：🪟 当前窗口 / 🌐 所有窗口<br>
          • <strong>分组过滤</strong>：使用右上角下拉菜单按网站分组<br>
          • <strong>智能排序</strong>：按访问历史自动排序，常用标签页在前
        </div>
        
        <div style="font-size: 14px; font-weight: bold; color: #2d3748; margin-bottom: 12px;">
          ⚡ 命令列表
        </div>
      </div>
    `;

    this.availableCommands.forEach((command, index) => {
      const isEvenIndex = index % 2 === 0;
      const bgColor = isEvenIndex ? 'rgba(102, 126, 234, 0.05)' : 'rgba(255, 255, 255, 0.8)';
      
      html += `
        <div style="
          margin: 4px 16px; 
          padding: 12px; 
          background: ${bgColor}; 
          border-radius: 8px;
          border-left: 3px solid #667eea;
        ">
          <div style="display: flex; align-items: center; margin-bottom: 4px;">
            <span style="font-weight: bold; color: #667eea; font-family: monospace; font-size: 13px;">
              ${command.cmd}
            </span>
            <span style="font-size: 11px; color: #4a5568; margin-left: 8px;">
              ${command.desc}
            </span>
          </div>
          ${detailed ? `
            <div style="font-size: 10px; color: #718096; font-family: monospace; margin-top: 4px;">
              💡 ${command.example}
            </div>
          ` : ''}
        </div>
      `;
    });

    if (detailed) {
      html += `
        <div style="padding: 16px;">
          <div style="font-size: 14px; font-weight: bold; color: #2d3748; margin-bottom: 12px;">
            💡 使用技巧
          </div>
          <div style="background: #fff5f5; border: 1px solid #feb2b2; padding: 12px; border-radius: 8px; margin-bottom: 12px; font-size: 12px; line-height: 1.5;">
            <strong>@remove 命令说明：</strong><br>
            • 输入 <code>@remove</code> 后按回车，默认删除第一个标签页<br>
            • 使用 ↑↓ 键选择要删除的标签页<br>
            • 支持参数：<code>@remove loading</code> 删除标题包含 "loading" 的标签页
          </div>
          <div style="background: #f0fff4; border: 1px solid #9ae6b4; padding: 12px; border-radius: 8px; margin-bottom: 12px; font-size: 12px; line-height: 1.5;">
            <strong>@rename 命令说明：</strong><br>
            • 输入 <code>@rename 新标题</code> 快速重命名当前选中的标签页<br>
            • 例如：<code>@rename 工作文档</code> 将标签页标题改为"工作文档"<br>
            • 浏览器标签页会立即显示新标题
          </div>
          
          <div style="background: #f0fff4; border: 1px solid #9ae6b4; padding: 12px; border-radius: 8px; margin-bottom: 12px; font-size: 12px; line-height: 1.5;">
            <strong>@group 命令说明：</strong><br>
            • 输入 <code>@group</code> 显示所有分组<br>
            • 使用 <code>@group github</code> 快速定位到 GitHub 分组<br>
            • 按 Esc 键退出分组视图
          </div>
          
          <div style="background: #fffaf0; border: 1px solid #fbd38d; padding: 12px; border-radius: 8px; margin-bottom: 12px; font-size: 12px; line-height: 1.5;">
            <strong>键盘快捷键：</strong><br>
            • <code>Ctrl+A</code> 全选搜索框内容<br>
            • <code>Esc</code> 退出命令模式或分组视图<br>
            • <code>↑↓</code> 导航选择<br>
            • <code>Enter</code> 确认操作<br>
            ${shortcutStatus.html}
          </div>
          
          <div style="background: #e6fffa; border: 1px solid #81e6d9; padding: 12px; border-radius: 8px; margin-bottom: 12px; font-size: 12px; line-height: 1.5;">
            <strong>🔧 快捷键设置：</strong><br>
            • <strong>Windows：</strong> <code>Ctrl+Shift+S</code> 快速打开 QuickTab<br>
            • <strong>Mac：</strong> <code>Command+Shift+S</code> 快速打开 QuickTab<br>
            <br>
            <div style="text-align: center; margin: 12px 0;">
              <button id="openShortcutSettingsBtn" style="
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                border: none;
                padding: 8px 16px;
                border-radius: 6px;
                font-size: 12px;
                cursor: pointer;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
                margin-right: 8px;
              ">
                ⚙️ 打开快捷键设置页面
              </button>
              <button id="showShortcutGuideBtn" style="
                background: linear-gradient(135deg, #48bb78 0%, #38a169 100%);
                color: white;
                border: none;
                padding: 8px 16px;
                border-radius: 6px;
                font-size: 12px;
                cursor: pointer;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
              ">
                📖 快捷键设置指南
              </button>
            </div>
            <em style="color: #2d3748;">💡 如果快捷键不可用，点击上方按钮前往设置页面修改</em>
          </div>
        </div>
      `;
    } else {
      html += `
        <div style="padding: 16px; text-align: center;">
          <div style="font-size: 12px; color: #718096; margin-bottom: 8px;">
            输入 <strong>@help</strong> 查看详细使用说明
          </div>
          <div style="font-size: 11px; color: #a0aec0;">
            按 Esc 键退出命令模式
          </div>
        </div>
      `;
    }

    tabsList.innerHTML = html;
    
    // 添加事件监听器
    setTimeout(() => {
      const shortcutBtn = document.getElementById('openShortcutSettingsBtn');
      if (shortcutBtn) {
        shortcutBtn.addEventListener('click', () => {
          this.openShortcutSettings();
        });
      }
      
      const guideBtn = document.getElementById('showShortcutGuideBtn');
      if (guideBtn) {
        guideBtn.addEventListener('click', () => {
          this.showShortcutGuideInline();
        });
      }
    }, 100);
  }

  // 显示命令预览
  showCommandPreview(input) {
    const tabsList = document.getElementById('tabsList');
    const parts = input.split(' ');
    const command = parts[0];
    const args = parts.slice(1).join(' ');

    let preview = '';
    let targetTabs = [];

    switch (command) {
      case '@remove':
      case '@close':
        targetTabs = this.getTargetTabs(args);
        preview = `将${command === '@remove' ? '删除' : '关闭'} ${targetTabs.length} 个标签页`;
        break;
      case '@mute':
        targetTabs = this.getTargetTabs(args);
        preview = `将静音 ${targetTabs.length} 个标签页`;
        break;
      case '@pin':
        targetTabs = this.getTargetTabs(args);
        preview = `将固定 ${targetTabs.length} 个标签页`;
        break;
      case '@group':
        if (args) {
          const matchingDomains = Object.keys(this.groupedTabs).filter(domain => 
            domain.toLowerCase().includes(args.toLowerCase())
          );
          preview = matchingDomains.length > 0 ? 
            `将定位到匹配的分组 (${matchingDomains.length}个)` : 
            '未找到匹配的分组';
        } else {
          preview = '选择要定位到的分组';
        }
        break;
      case '@rename':
        if (args) {
          const targetTab = this.getTargetTab();
          if (targetTab) {
            preview = `将重命名 "${targetTab.title}" 为 "${args}"`;
          } else {
            preview = '没有可重命名的标签页';
          }
        } else {
          preview = '请输入新标题，例如: @rename 工作文档';
        }
        break;
      default:
        preview = '未知命令，输入 @help 查看帮助';
    }

    let html = `
      <div style="padding: 16px; text-align: center;">
        <div style="font-size: 16px; margin-bottom: 8px;">🎯 命令预览</div>
        <div style="font-size: 13px; color: #667eea; margin-bottom: 16px;">
          ${preview}
        </div>
        <div style="font-size: 11px; color: #718096;">
          按 Enter 执行命令
        </div>
      </div>
    `;

    // 显示目标标签页
    if (targetTabs.length > 0) {
      html += `<div style="margin: 16px; font-size: 12px; font-weight: bold; color: #2d3748;">目标标签页:</div>`;
      targetTabs.slice(0, 5).forEach(tab => {
        html += `
          <div style="
            margin: 4px 16px; 
            padding: 8px; 
            background: rgba(255, 255, 255, 0.8); 
            border-radius: 6px;
            font-size: 11px;
            display: flex;
            align-items: center;
          ">
            <span style="margin-right: 8px;">${this.getFallbackIcon(tab.url)}</span>
            <div style="flex: 1; min-width: 0;">
              <div style="font-weight: 500; color: #2d3748; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                ${this.escapeHtml(tab.title)}
              </div>
              <div style="color: #718096; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                ${this.escapeHtml(tab.url)}
              </div>
            </div>
          </div>
        `;
      });
      
      if (targetTabs.length > 5) {
        html += `<div style="text-align: center; color: #718096; font-size: 11px; margin: 8px;">...还有 ${targetTabs.length - 5} 个标签页</div>`;
      }
    }

    tabsList.innerHTML = html;
  }

  // 获取命令目标标签页
  getTargetTabs(args) {
    if (!args) return [];

    // 解析参数
    if (args.startsWith('domain:')) {
      const domain = args.replace('domain:', '');
      return this.tabs.filter(tab => this.extractDomain(tab.url) === domain);
    }

    // 预定义条件
    switch (args) {
      case 'current':
        return this.tabs.filter(tab => tab.active);
      case 'loading':
        return this.tabs.filter(tab => tab.status === 'loading');
      case 'audible':
        return this.tabs.filter(tab => tab.audible);
      case 'muted':
        return this.tabs.filter(tab => tab.mutedInfo && tab.mutedInfo.muted);
      case 'pinned':
        return this.tabs.filter(tab => tab.pinned);
      case 'duplicates':
        return this.tabs.filter(tab => this.getDuplicateCount(tab.url) > 1);
      case 'system':
        return this.tabs.filter(tab => tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://'));
      default:
        // 尝试模糊搜索
        return this.tabs.filter(tab => 
          this.fuzzyMatch(tab.title, args) ||
          this.fuzzyMatch(tab.url, args) ||
          this.fuzzyMatch(this.extractDomain(tab.url), args)
        );
    }
  }

  // 执行命令
  async executeCommand(input) {
    const parts = input.split(' ');
    const command = parts[0];
    const args = parts.slice(1).join(' ');
    
    try {
      switch (command) {
        case '@remove':
        case '@close':
          await this.executeCloseCommand(args);
          break;
        case '@mute':
          await this.executeMuteCommand(args);
          break;
        case '@pin':
          await this.executePinCommand(args);
          break;
        case '@group':
          await this.executeGroupSearch(args);
          break;
        case '@rename':
          await this.executeRenameCommand(args);
          break;
        case '@help':
          // 已经在handleCommandInput中处理
          break;
        default:
          alert(`未知命令: ${command}\\n输入 @help 查看帮助`);
      }
    } catch (error) {
      console.error('命令执行失败:', error);
      alert('命令执行失败，请重试');
    }

    // 退出命令模式，刷新列表
    this.exitCommandMode();
    await this.loadTabs();
    this.filterTabs();
    this.renderTabs();
  }

  // 执行关闭命令
  async executeCloseCommand(args) {
    const targetTabs = this.getTargetTabs(args);
    
    if (targetTabs.length === 0) {
      alert('没有找到匹配的标签页');
      return;
    }

    const confirmClose = confirm(
      `确定要关闭 ${targetTabs.length} 个标签页吗？\\n\\n条件: ${args || '未指定'}`
    );
    
    if (confirmClose) {
      const tabIds = targetTabs.map(tab => tab.id);
      await chrome.tabs.remove(tabIds);
    }
  }

  // 执行静音命令
  async executeMuteCommand(args) {
    const targetTabs = this.getTargetTabs(args);
    
    if (targetTabs.length === 0) {
      alert('没有找到匹配的标签页');
      return;
    }

    const confirmMute = confirm(
      `确定要静音 ${targetTabs.length} 个标签页吗？\\n\\n条件: ${args || '未指定'}`
    );
    
    if (confirmMute) {
      for (const tab of targetTabs) {
        await chrome.tabs.update(tab.id, { muted: true });
      }
    }
  }

  // 执行group搜索命令
  async executeGroupSearch(args) {
    if (!args) {
      alert('请指定要搜索的分组关键词\n例如: @group github');
      return;
    }

    // 使用更强大的搜索算法，支持模糊匹配
    const matchingDomains = Object.keys(this.groupedTabs).filter(domain => {
      const keywords = args.toLowerCase().split(' ').filter(k => k.length > 0);
      return keywords.every(keyword => 
        domain.toLowerCase().includes(keyword) || 
        // 也搜索标签页标题
        this.groupedTabs[domain].some(tab => 
          tab.title.toLowerCase().includes(keyword)
        )
      );
    });

    if (matchingDomains.length === 0) {
      alert(`没有找到匹配 "${args}" 的分组`);
      return;
    }

    // 按标签页数量排序，最多的在前
    matchingDomains.sort((a, b) => this.groupedTabs[b].length - this.groupedTabs[a].length);

    if (matchingDomains.length === 1) {
      // 只有一个匹配项，直接跳转
      const domain = matchingDomains[0];
      const group = { domain, tabs: this.groupedTabs[domain], count: this.groupedTabs[domain].length };
      this.executeGroupCommand(group);
    } else {
      // 多个匹配项，让用户选择
      const domainList = matchingDomains.map((domain, index) => 
        `${index + 1}. ${domain} (${this.groupedTabs[domain].length}个标签页)`
      ).join('\n');
      
      const selectedIndex = prompt(
        `找到多个匹配的分组，请输入序号 (1-${matchingDomains.length}):\n\n${domainList}`
      );
      
      const index = parseInt(selectedIndex) - 1;
      if (index >= 0 && index < matchingDomains.length) {
        const domain = matchingDomains[index];
        const group = { domain, tabs: this.groupedTabs[domain], count: this.groupedTabs[domain].length };
        this.executeGroupCommand(group);
      }
    }
  }

  // 执行固定命令
  async executePinCommand(args) {
    const targetTabs = this.getTargetTabs(args);
    
    if (targetTabs.length === 0) {
      alert('没有找到匹配的标签页');
      return;
    }

    const confirmPin = confirm(
      `确定要固定 ${targetTabs.length} 个标签页吗？\\n\\n条件: ${args || '未指定'}`
    );
    
    if (confirmPin) {
      for (const tab of targetTabs) {
        await chrome.tabs.update(tab.id, { pinned: true });
      }
    }
  }

  // 更新筛选器选项（动态添加域名分组）
  updateFilterOptions() {
    const groupSelect = document.getElementById('groupSelect');
    if (!groupSelect) return;

    // 保存当前选中值
    const currentValue = groupSelect.value;
    
    // 重建选项
    groupSelect.innerHTML = `<option value="">📂 按网站分组</option>`;

    // 按标签页数量排序添加域名选项
    Object.entries(this.groupedTabs)
      .sort((a, b) => b[1].length - a[1].length)
      .forEach(([domain, tabs]) => {
        if (tabs.length > 1) { // 只显示有多个标签页的域名
          const option = document.createElement('option');
          option.value = `domain:${domain}`;
          option.textContent = `${this.getDomainIcon(domain)} ${domain} (${tabs.length})`;
          groupSelect.appendChild(option);
        }
      });

    // 恢复选中值
    groupSelect.value = currentValue;
  }

  // 显示分组视图
  showGroupView(groupKey) {
    if (!groupKey) {
      // 恢复正常视图
      this.filterTabs();
      this.renderTabs();
      this.updateWindowInfo(); // 恢复正常视图时更新窗口信息提示
      return;
    }
    
    if (groupKey.startsWith('domain:')) {
      const domain = groupKey.replace('domain:', '');
      const groupedTabs = this.groupedTabs[domain] || [];
      this.displayGroupedTabs(domain, groupedTabs);
    }
  }

  // 显示分组的标签页
  displayGroupedTabs(domain, tabs) {
    const tabsList = document.getElementById('tabsList');
    if (!tabsList) return;

    // 清空现有内容
    tabsList.innerHTML = '';

    // 创建分组头部
    const headerDiv = document.createElement('div');
    headerDiv.style.cssText = `
      padding: 16px; 
      text-align: center; 
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); 
      color: white; 
      margin: -20px -20px 16px -20px;
    `;
    headerDiv.innerHTML = `
      <div style="font-size: 18px; font-weight: bold; margin-bottom: 8px;">
        ${this.getDomainIcon(domain)} ${domain}
      </div>
      <div style="font-size: 14px; opacity: 0.9;">
        共 ${tabs.length} 个标签页
      </div>
      <button id="closeAllButton" style="
        background: rgba(245, 101, 101, 0.9);
        color: white;
        border: none;
        padding: 6px 12px;
        border-radius: 4px;
        font-size: 12px;
        margin-top: 8px;
        cursor: pointer;
      ">
        🗑️ 关闭所有 ${domain} 标签页
      </button>
    `;
    
    // 绑定关闭按钮事件
    const closeAllButton = headerDiv.querySelector('#closeAllButton');
    if (closeAllButton) {
      closeAllButton.addEventListener('click', () => {
        this.closeAllTabsInGroup(domain);
      });
    }
    tabsList.appendChild(headerDiv);

    // 添加标签页
    tabs.forEach((tab, index) => {
      const tabElement = this.createTabElement(tab, index);
      tabsList.appendChild(tabElement);
    });

    // 创建返回按钮
    const footerDiv = document.createElement('div');
    footerDiv.style.cssText = 'padding: 16px; text-align: center;';
    footerDiv.innerHTML = `
      <button id="backToAllButton" style="
        background: #667eea;
        color: white;
        border: none;
        padding: 8px 16px;
        border-radius: 6px;
        font-size: 12px;
        cursor: pointer;
      ">
        ← 返回全部标签页
      </button>
    `;
    
    // 绑定返回按钮事件
    const backToAllButton = footerDiv.querySelector('#backToAllButton');
    if (backToAllButton) {
      backToAllButton.addEventListener('click', () => {
        const groupSelect = document.getElementById('groupSelect');
        if (groupSelect) {
          groupSelect.value = '';
        }
        this.showGroupView('');
      });
    }
    tabsList.appendChild(footerDiv);
    
    // 更新窗口信息提示（在分组视图中隐藏）
    this.updateWindowInfo();
  }

  // 关闭分组中的所有标签页
  async closeAllTabsInGroup(domain) {
    const tabs = this.groupedTabs[domain] || [];
    if (tabs.length === 0) return;

    if (!confirm(`确定要关闭所有 ${domain} 的标签页吗？\n\n将关闭 ${tabs.length} 个标签页`)) {
      return;
    }

    try {
      const tabIds = tabs.map(tab => tab.id);
      await chrome.tabs.remove(tabIds);
      this.showStatusMessage(`✅ 已关闭 ${tabs.length} 个 ${domain} 标签页`, 'success', 3000);
      
      // 刷新标签页列表
      await this.loadTabs();
      this.showGroupView(''); // 返回全部视图
    } catch (error) {
      console.error('❌ 批量关闭标签页失败:', error);
      this.showStatusMessage('❌ 批量关闭失败', 'error', 3000);
    }
  }

  // 显示批量删除选项
  showBatchDeleteOptions() {
    const tabsList = document.getElementById('tabsList');
    if (!tabsList) return;

    // 分析重复标签页
    const duplicates = this.findDuplicateTabs();
    const emptyTabs = this.findEmptyTabs();
    
    let html = `
      <div style="padding: 20px; text-align: center; background: linear-gradient(135deg, #f56565 0%, #e53e3e 100%); color: white; margin: -20px -20px 16px -20px;">
        <div style="font-size: 20px; font-weight: bold; margin-bottom: 8px;">🗑️ 批量删除</div>
        <div style="font-size: 14px; opacity: 0.9;">清理重复和无用的标签页</div>
      </div>
      
      <div style="padding: 0 16px;">
    `;

    if (duplicates.length > 0) {
      html += `
        <div style="background: #fff5f5; border: 1px solid #feb2b2; padding: 16px; border-radius: 8px; margin-bottom: 16px;">
          <div style="font-size: 14px; font-weight: bold; color: #c53030; margin-bottom: 8px;">
            🔄 重复标签页 (${duplicates.length} 个)
          </div>
          <div style="font-size: 12px; color: #4a5568; margin-bottom: 12px;">
            相同URL的标签页，保留最新的，删除重复的
          </div>
          <button id="closeDuplicateTabsBtn" style="
            background: #f56565;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-size: 12px;
            cursor: pointer;
          ">
            删除 ${duplicates.length} 个重复标签页
          </button>
        </div>
      `;
    }

    if (emptyTabs.length > 0) {
      html += `
        <div style="background: #fffaf0; border: 1px solid #fbd38d; padding: 16px; border-radius: 8px; margin-bottom: 16px;">
          <div style="font-size: 14px; font-weight: bold; color: #c05621; margin-bottom: 8px;">
            📄 空白/加载页面 (${emptyTabs.length} 个)
          </div>
          <div style="font-size: 12px; color: #4a5568; margin-bottom: 12px;">
            空白页面、加载失败或新标签页
          </div>
          <button id="closeEmptyTabsBtn" style="
            background: #ed8936;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-size: 12px;
            cursor: pointer;
          ">
            删除 ${emptyTabs.length} 个空白页面
          </button>
        </div>
      `;
    }

    if (duplicates.length === 0 && emptyTabs.length === 0) {
      html += `
        <div style="text-align: center; padding: 40px; color: #718096;">
          <div style="font-size: 48px; margin-bottom: 16px;">✨</div>
          <div style="font-size: 16px; font-weight: bold;">标签页很干净！</div>
          <div style="font-size: 12px; margin-top: 8px;">没有发现重复或无用的标签页</div>
        </div>
      `;
    }

    html += `
        <div style="text-align: center; margin-top: 20px;">
          <button id="returnToTabsBtn" style="
            background: #667eea;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-size: 12px;
            cursor: pointer;
          ">
            ← 返回标签页列表
          </button>
        </div>
      </div>
    `;

    tabsList.innerHTML = html;
    
    // 添加事件监听器
    setTimeout(() => {
      const closeDuplicateBtn = document.getElementById('closeDuplicateTabsBtn');
      if (closeDuplicateBtn) {
        closeDuplicateBtn.addEventListener('click', () => {
          this.closeDuplicateTabs();
        });
      }
      
      const closeEmptyBtn = document.getElementById('closeEmptyTabsBtn');
      if (closeEmptyBtn) {
        closeEmptyBtn.addEventListener('click', () => {
          this.closeEmptyTabs();
        });
      }
      
      const returnBtn = document.getElementById('returnToTabsBtn');
      if (returnBtn) {
        returnBtn.addEventListener('click', () => {
          this.renderTabs();
        });
      }
    }, 100);
    
    // 更新窗口信息提示（在批量删除视图中隐藏）
    this.updateWindowInfo();
  }

  // 查找重复标签页
  findDuplicateTabs() {
    const urlGroups = {};
    const duplicates = [];

    this.tabs.forEach(tab => {
      if (!urlGroups[tab.url]) {
        urlGroups[tab.url] = [];
      }
      urlGroups[tab.url].push(tab);
    });

    Object.values(urlGroups).forEach(group => {
      if (group.length > 1) {
        // 保留最新的，其余的都是重复的
        group.sort((a, b) => b.id - a.id);
        duplicates.push(...group.slice(1));
      }
    });

    return duplicates;
  }

  // 查找空白标签页
  findEmptyTabs() {
    return this.tabs.filter(tab => {
      return tab.url === 'chrome://newtab/' || 
             tab.url === 'about:blank' ||
             tab.url.startsWith('chrome://newtab') ||
             tab.title === '新标签页' ||
             tab.title === 'New Tab' ||
             tab.status === 'loading' && tab.title === ''
    });
  }

  // 关闭重复标签页
  async closeDuplicateTabs() {
    const duplicates = this.findDuplicateTabs();
    if (duplicates.length === 0) return;

    if (!confirm(`确定要删除 ${duplicates.length} 个重复标签页吗？`)) {
      return;
    }

    try {
      const tabIds = duplicates.map(tab => tab.id);
      await chrome.tabs.remove(tabIds);
      this.showStatusMessage(`✅ 已删除 ${duplicates.length} 个重复标签页`, 'success', 3000);
      
      await this.loadTabs();
      this.renderTabs();
    } catch (error) {
      console.error('❌ 删除重复标签页失败:', error);
      this.showStatusMessage('❌ 删除重复标签页失败', 'error', 3000);
    }
  }

  // 关闭空白标签页
  async closeEmptyTabs() {
    const emptyTabs = this.findEmptyTabs();
    if (emptyTabs.length === 0) return;

    if (!confirm(`确定要删除 ${emptyTabs.length} 个空白标签页吗？`)) {
      return;
    }

    try {
      const tabIds = emptyTabs.map(tab => tab.id);
      await chrome.tabs.remove(tabIds);
      this.showStatusMessage(`✅ 已删除 ${emptyTabs.length} 个空白标签页`, 'success', 3000);
      
      await this.loadTabs();
      this.renderTabs();
    } catch (error) {
      console.error('❌ 删除空白标签页失败:', error);
      this.showStatusMessage('❌ 删除空白标签页失败', 'error', 3000);
    }
  }





  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // 检查是否首次使用
  async checkFirstTimeUse() {
    try {
      const result = await chrome.storage.local.get(['hasShownWelcome']);
      if (!result.hasShownWelcome) {
        // 首次使用，显示欢迎消息和帮助
        setTimeout(() => {
          this.showWelcomeMessage();
        }, 500);
        
        // 标记已经显示过欢迎消息
        chrome.storage.local.set({ hasShownWelcome: true });
      }
    } catch (error) {
      console.error('检查首次使用状态失败:', error);
    }
  }

  // 显示欢迎消息
  async showWelcomeMessage() {
    // 检查快捷键状态
    const shortcutStatus = await this.checkShortcutStatus();
    
    if (shortcutStatus.hasShortcut) {
      this.showStatusMessage(`👋 欢迎使用 QuickTab! 按 ${shortcutStatus.shortcut} 快速打开`, 'success', 5000);
    } else {
      this.showStatusMessage('👋 欢迎使用 QuickTab! 点击"❓ 帮助"设置快捷键', 'success', 5000);
    }
  }

  // 显示状态消息
  showStatusMessage(message, type = 'info', duration = 2000) {
    // 创建或获取状态消息容器
    let statusContainer = document.getElementById('statusMessage');
    if (!statusContainer) {
      statusContainer = document.createElement('div');
      statusContainer.id = 'statusMessage';
      statusContainer.style.cssText = `
        position: fixed;
        top: 10px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(0, 0, 0, 0.8);
        color: white;
        padding: 8px 16px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 500;
        z-index: 9999;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        backdrop-filter: blur(10px);
        transition: all 0.3s ease;
        opacity: 0;
        max-width: 350px;
        text-align: center;
        white-space: pre-line;
      `;
      document.body.appendChild(statusContainer);
    }

    // 设置消息内容和样式
    statusContainer.textContent = message;
    statusContainer.style.opacity = '1';
    
    // 根据类型设置颜色
    switch (type) {
      case 'success':
        statusContainer.style.background = 'rgba(16, 185, 129, 0.9)';
        break;
      case 'error':
        statusContainer.style.background = 'rgba(239, 68, 68, 0.9)';
        break;
      case 'warning':
        statusContainer.style.background = 'rgba(245, 158, 11, 0.9)';
        break;
      default: // info
        statusContainer.style.background = 'rgba(59, 130, 246, 0.9)';
    }

    // 自动隐藏
    setTimeout(() => {
      if (statusContainer) {
        statusContainer.style.opacity = '0';
        setTimeout(() => {
          if (statusContainer && statusContainer.parentNode) {
            statusContainer.parentNode.removeChild(statusContainer);
          }
        }, 300);
      }
    }, duration);

    console.log(`📢 状态消息 [${type}]: ${message}`);
  }

  // 检查快捷键状态
  async checkShortcutStatus() {
    try {
      const commands = await chrome.commands.getAll();
      const toggleCommand = commands.find(cmd => cmd.name === 'toggle_sidebar');
      
      // 检测操作系统平台
      const isMac = /Mac|iPhone|iPod|iPad/i.test(navigator.userAgent);
      const defaultShortcut = isMac ? 'Command+Shift+S' : 'Ctrl+Shift+S';
      
      if (toggleCommand && toggleCommand.shortcut) {
        return {
          hasShortcut: true,
          shortcut: toggleCommand.shortcut,
          html: `<br><strong>🔥 全局快捷键：</strong> <code>${toggleCommand.shortcut}</code> <span style="color: #48bb78;">(已设置)</span>`
        };
      } else {
        return {
          hasShortcut: false,
          shortcut: null,
          html: `<br><strong>⚠️ 全局快捷键：</strong> <span style="color: #e53e3e;">未设置</span><br>
                 <strong>建议设置：</strong> <code>${defaultShortcut}</code><br>
                 <a href="chrome://extensions/shortcuts" target="_blank" style="color: #667eea; text-decoration: underline;">
                   👆 点击这里进入Chrome扩展快捷键设置页面
                 </a><br>
                 <small style="color: #718096;">设置后可以在任何页面按快捷键快速打开QuickTab</small>`
        };
      }
    } catch (error) {
      console.error('检查快捷键状态失败:', error);
      return {
        hasShortcut: false,
        shortcut: null,
        html: `<br><strong>快捷键：</strong> <span style="color: #e53e3e;">检查失败</span>`
      };
    }
  }

  // 打开Chrome快捷键设置页面
  async openShortcutSettings() {
    try {
      console.log('🔧 打开快捷键设置页面');
      await chrome.tabs.create({
        url: 'chrome://extensions/shortcuts'
      });
      console.log('✅ 已打开快捷键设置页面');
      
      // 显示友好提示
      this.showStatusMessage('🎯 已打开快捷键设置页面，请找到 QuickTab 进行设置', 'success', 4000);
      
      // 关闭当前弹窗
      setTimeout(() => {
        window.close();
      }, 1000);
      
    } catch (error) {
      console.error('❌ 打开快捷键设置页面失败:', error);
      this.showStatusMessage('❌ 无法打开设置页面，请手动访问 chrome://extensions/shortcuts', 'error', 5000);
    }
  }

  async activateTab(tabId) {
    try {
      console.log('🎯 激活标签页:', tabId);
      
      // 从所有标签页中查找目标标签页
      const tab = this.allTabs.find(t => t.id === tabId);
      
      if (tab) {
        console.log(`✅ 找到标签页: ${tab.title}`);
        
        // 保存最近访问记录
        this.saveRecentTab(tab);
        
        // 如果当前在分组视图中，清理分组选择状态，避免下次打开时状态混乱
        if (this._isInGroupView()) {
          const groupSelect = document.getElementById('groupSelect');
          if (groupSelect) {
            groupSelect.value = '';
          }
        }
        
        // 获取当前窗口ID
        const currentWindowId = await this.getCurrentWindowId();
        const isCurrentWindow = tab.windowId === currentWindowId;
        
        if (isCurrentWindow) {
          // 同窗口操作：直接激活标签页
          await chrome.tabs.update(tabId, { active: true });
          console.log(`✅ 已跳转到当前窗口标签页: ${tab.title}`);
          this.showStatusMessage(`✅ 已跳转：${tab.title}`, 'success', 2000);
        } else {
          // 跨窗口操作：明确告知用户需要手动切换
          console.log(`🪟 跨窗口操作 - 目标窗口: ${tab.windowId}, 当前窗口: ${currentWindowId}`);
          
          // 直接激活标签页
          await chrome.tabs.update(tabId, { active: true });
          console.log(`✅ 已跳转到跨窗口标签页: ${tab.title}`);
          
          // 获取窗口信息用于提示
          let windowInfo = '';
          try {
            const allWindows = await chrome.windows.getAll();
            const windowIndex = allWindows.findIndex(w => w.id === tab.windowId) + 1;
            windowInfo = `窗口 ${windowIndex}`;
          } catch (error) {
            windowInfo = `其他窗口`;
          }
          
          // 尝试聚焦窗口（通常会失败）
          let windowFocused = false;
          try {
            await chrome.windows.update(tab.windowId, { focused: true });
            windowFocused = true;
          } catch (windowError) {
            // 预期的失败，不输出错误
          }
          
          if (windowFocused) {
            this.showStatusMessage(`✅ 已跳转并切换到${windowInfo}`, 'success', 3000);
          } else {
            // 大多数情况下会走这里 - 提供清晰的指引
            this.showStatusMessage(`🎯 已跳转到标签页！\n📍 请手动切换到【${windowInfo}】查看\n💡 方法：Alt+Tab 或点击任务栏`, 'warning', 6000);
          }
        }
        
        // 延迟关闭弹窗，让用户看到反馈
        setTimeout(() => {
          window.close();
        }, isCurrentWindow ? 800 : 2000);
        
      } else {
        console.error('❌ 未找到标签页 ID:', tabId);
        this.showStatusMessage('未找到指定的标签页', 'error', 3000);
      }
      
    } catch (error) {
      console.error('❌ 激活标签页失败:', error);
      // 显示错误提示
      this.showStatusMessage('激活标签页失败: ' + error.message, 'error', 3000);
    }
  }

  async closeTab(tabId) {
    try {
      console.log('❌ 关闭标签页:', tabId);
      await chrome.tabs.remove(tabId);
      
      // 从本地列表中移除
      this.tabs = this.tabs.filter(tab => tab.id !== tabId);
      
      // 重新分组、过滤和渲染
      this.groupTabsByDomain();
      this.filterTabs();
      this.renderTabs();
      
      // 更新统计
      const totalTabsElement = document.getElementById('totalTabs');
      if (totalTabsElement) {
        totalTabsElement.textContent = this.tabs.length;
      }
      
    } catch (error) {
      console.error('❌ 关闭标签页失败:', error);
    }
  }

  // 显示快捷键设置指南（内联版本）
  showShortcutGuideInline() {
    const tabsList = document.getElementById('tabsList');
    
    let html = `
      <div style="padding: 16px; text-align: center; background: linear-gradient(135deg, #48bb78 0%, #38a169 100%); color: white; margin: -20px -20px 0 -20px;">
        <div style="font-size: 20px; margin-bottom: 8px;">⌨️ 快捷键设置指南</div>
        <div style="font-size: 12px; opacity: 0.9;">
          让 QuickTab 使用更便捷
        </div>
      </div>
      
      <div style="padding: 20px;">
        <div style="background: #f0fff4; border: 1px solid #9ae6b4; padding: 16px; border-radius: 8px; margin-bottom: 16px;">
          <h3 style="color: #22543d; margin: 0 0 12px 0; font-size: 16px;">🎯 为什么需要设置快捷键？</h3>
          <ul style="color: #2d3748; font-size: 13px; line-height: 1.6; margin: 0; padding-left: 20px;">
            <li>快速打开 QuickTab，无需点击扩展图标</li>
            <li>在任何页面都能快速管理标签页</li>
            <li>提高工作效率，减少鼠标操作</li>
            <li>支持全局快捷键，不受页面限制</li>
          </ul>
        </div>
        
        <div style="background: #e6fffa; border: 1px solid #81e6d9; padding: 16px; border-radius: 8px; margin-bottom: 16px;">
          <h3 style="color: #234e52; margin: 0 0 12px 0; font-size: 16px;">📋 设置步骤</h3>
          <div style="color: #2d3748; font-size: 13px; line-height: 1.6;">
            <div style="margin-bottom: 12px;">
              <strong>步骤 1：</strong> 点击下方"打开设置页面"按钮
            </div>
            <div style="margin-bottom: 12px;">
              <strong>步骤 2：</strong> 在设置页面找到"QuickTab"扩展
            </div>
            <div style="margin-bottom: 12px;">
              <strong>步骤 3：</strong> 点击"打开 QuickTab 快速标签页管理器"右侧的输入框
            </div>
            <div style="margin-bottom: 12px;">
              <strong>步骤 4：</strong> 按下您想要的快捷键组合（如 Ctrl+Shift+T）
            </div>
            <div>
              <strong>步骤 5：</strong> 设置完成后，关闭设置页面即可使用
            </div>
          </div>
        </div>
        
        <div style="background: #fef5e7; border: 1px solid #f6ad55; padding: 16px; border-radius: 8px; margin-bottom: 16px;">
          <h3 style="color: #744210; margin: 0 0 12px 0; font-size: 16px;">💡 推荐快捷键组合</h3>
          <div style="color: #2d3748; font-size: 13px; line-height: 1.6;">
            <div style="margin-bottom: 8px;">
              <strong>Windows/Linux：</strong>
              <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 3px; margin: 0 4px;">Ctrl+Shift+S</code>
              <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 3px; margin: 0 4px;">Ctrl+Shift+T</code>
              <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 3px; margin: 0 4px;">Ctrl+Shift+Q</code>
            </div>
            <div>
              <strong>Mac：</strong>
              <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 3px; margin: 0 4px;">Command+Shift+S</code>
              <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 3px; margin: 0 4px;">Command+Shift+T</code>
              <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 3px; margin: 0 4px;">Command+Shift+Q</code>
            </div>
          </div>
        </div>
        
        <div style="background: #f7fafc; border: 1px solid #e2e8f0; padding: 16px; border-radius: 8px; margin-bottom: 20px;">
          <h3 style="color: #2d3748; margin: 0 0 12px 0; font-size: 16px;">⚠️ 注意事项</h3>
          <ul style="color: #4a5568; font-size: 13px; line-height: 1.6; margin: 0; padding-left: 20px;">
            <li>快捷键不能与系统或其他扩展冲突</li>
            <li>建议使用 Ctrl/Command + Shift + 字母 的组合</li>
            <li>设置后立即生效，无需重启浏览器</li>
            <li>如果快捷键不生效，请检查是否有冲突</li>
          </ul>
        </div>
        
        <div style="text-align: center;">
          <button id="openShortcutSettingsFromGuide" style="
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            border: none;
            padding: 12px 24px;
            border-radius: 8px;
            font-size: 14px;
            cursor: pointer;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            margin-right: 12px;
          ">
            ⚙️ 打开设置页面
          </button>
          <button id="backToHelpFromGuide" style="
            background: linear-gradient(135deg, #a0aec0 0%, #718096 100%);
            color: white;
            border: none;
            padding: 12px 24px;
            border-radius: 8px;
            font-size: 14px;
            cursor: pointer;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
          ">
            ← 返回帮助
          </button>
        </div>
      </div>
    `;
    
    tabsList.innerHTML = html;
    
    // 添加事件监听器
    setTimeout(() => {
      const openBtn = document.getElementById('openShortcutSettingsFromGuide');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          this.openShortcutSettings();
        });
      }
      
      const backBtn = document.getElementById('backToHelpFromGuide');
      if (backBtn) {
        backBtn.addEventListener('click', () => {
          this.showCommandHelp(true);
        });
      }
    }, 100);
  }

}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', async () => {
  console.log('🌟 DOM加载完成，开始初始化标签页管理器');
  
  // 测试存储API是否可用
  try {
    localStorage.setItem('test', 'test');
    localStorage.removeItem('test');
    console.log('✅ localStorage可用');
  } catch (e) {
    console.error('❌ localStorage不可用:', e);
  }

  try {
    await chrome.storage.local.set({ 'test': 'test' });
    await chrome.storage.local.remove(['test']);
    console.log('✅ Chrome storage可用');
  } catch (e) {
    console.error('❌ Chrome storage不可用:', e);
  }
  
  const tabManager = new TabManagerPopup();
  window.tabManager = tabManager; // 设置全局引用，供onclick使用
});