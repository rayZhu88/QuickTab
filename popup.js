// 增强版弹窗式标签页管理器
class TabManagerPopup {
  constructor() {
    this.tabs = [];
    this.filteredTabs = [];
    this.searchQuery = '';
    this.currentView = 'all'; // 固定为 'all'，不再支持分组视图
    this.currentFilter = ''; // 过滤条件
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
    
    // 绑定事件
    this.bindEvents();
    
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


    // 过滤器切换
    const filterSelect = document.getElementById('filterSelect');
    if (filterSelect) {
      filterSelect.addEventListener('change', (e) => {
        this.currentFilter = e.target.value;
        this.filterTabs();
        this.renderTabs();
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
      
      this.tabs = await chrome.tabs.query({});
      console.log(`✅ 成功加载 ${this.tabs.length} 个标签页`);
      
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
    let tabs = [...this.tabs];
    
    // 应用搜索过滤
    if (this.searchQuery) {
      tabs = tabs.filter(tab => 
        this.fuzzyMatch(tab.title, this.searchQuery) ||
        this.fuzzyMatch(tab.url, this.searchQuery) ||
        this.fuzzyMatch(this.extractDomain(tab.url), this.searchQuery)
      );
    }
    
    // 应用条件过滤
    if (this.currentFilter) {
      tabs = tabs.filter(tab => this.matchesFilter(tab, this.currentFilter));
    }
    
    // 智能排序
    tabs.sort((a, b) => this.compareTabsPriority(a, b));
    
    this.filteredTabs = tabs;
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

    // 始终使用普通视图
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
  }


  createTabElement(tab, index = -1) {
    const tabElement = document.createElement('div');
    tabElement.className = 'tab-item';
    tabElement.dataset.tabId = tab.id;
    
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

    // 优先使用真实的favicon，如果无法加载则使用兜底图标
    if (tab.favIconUrl && tab.favIconUrl !== '' && !tab.favIconUrl.startsWith('chrome://')) {
      const faviconImg = document.createElement('img');
      faviconImg.src = tab.favIconUrl;
      faviconImg.style.cssText = `
        width: 16px; 
        height: 16px; 
        border-radius: 3px; 
        object-fit: cover;
        background: #f8f9fa;
      `;
      faviconImg.alt = '网站图标';
      
      // 创建兜底图标（隐藏状态）
      const fallbackDiv = document.createElement('div');
      fallbackDiv.style.cssText = `
        display: none; 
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

      // 加载失败时的处理
      faviconImg.addEventListener('error', () => {
        faviconImg.style.display = 'none';
        fallbackDiv.style.display = 'flex';
      });

      faviconContainer.appendChild(faviconImg);
      faviconContainer.appendChild(fallbackDiv);
    } else {
      // 没有favicon URL或是chrome://页面，直接显示兜底图标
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
      faviconContainer.appendChild(fallbackDiv);
    }

    // 创建内容区域
    const contentDiv = document.createElement('div');
    contentDiv.className = 'tab-content';
    contentDiv.innerHTML = `
      <div class="tab-title">${this.escapeHtml(tab.title)}</div>
      <div class="tab-url">${this.escapeHtml(tab.url)}</div>
    `;

    // 创建标签信息区域
    const infoDiv = document.createElement('div');
    infoDiv.className = 'tab-info';
    infoDiv.innerHTML = this.getTabInfo(tab);

    // 创建按钮区域
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'tab-actions';
    actionsDiv.innerHTML = `
      <button class="btn activate" data-tab-id="${tab.id}">🎯 激活</button>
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
    const closeBtn = tabElement.querySelector('.close');

    if (activateBtn) {
      activateBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.activateTab(tab.id);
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
    
    // 检查是否有重复
    const duplicateCount = this.getDuplicateCount(tab.url);
    if (duplicateCount > 1) {
      info.push(`<span style="color: #f97316;">🔄 ${duplicateCount}个相同</span>`);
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
    if (url.startsWith('https://')) return '🔒 安全连接';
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
      const result = await chrome.storage.local.get(['recentTabs', 'recentGroups']);
      this.recentTabs = result.recentTabs || [];
      this.recentGroups = result.recentGroups || [];
    } catch (error) {
      console.error('加载最近状态失败:', error);
      this.recentTabs = [];
      this.recentGroups = [];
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
  showCommandHelp(detailed = false) {
    const tabsList = document.getElementById('tabsList');
    
    let html = `
      <div style="padding: 16px; text-align: center; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; margin: -20px -20px 0 -20px;">
        <div style="font-size: 20px; margin-bottom: 8px;">📚 TabMaster Pro</div>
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
            • <code>Enter</code> 确认操作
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
    const filterSelect = document.getElementById('filterSelect');
    if (!filterSelect) return;

    // 保存当前选中值
    const currentValue = filterSelect.value;
    
    // 重建选项
    filterSelect.innerHTML = `
      <option value="">筛选条件</option>
      <option value="active">✨ 当前活跃</option>
      <option value="audible">🔊 有音频</option>
      <option value="muted">🔇 已静音</option>
      <option value="pinned">📌 已固定</option>
      <option value="loading">⏳ 加载中</option>
      <option value="duplicates">🔄 重复页面</option>
      <option value="system">🛡️ 系统页面</option>
      <option value="secure">🔒 安全连接</option>
    `;

    // 添加分割线
    const separator = document.createElement('option');
    separator.disabled = true;
    separator.textContent = '─────────────';
    filterSelect.appendChild(separator);

    // 按标签页数量排序添加域名选项
    Object.entries(this.groupedTabs)
      .sort((a, b) => b[1].length - a[1].length)
      .forEach(([domain, tabs]) => {
        if (tabs.length > 1) { // 只显示有多个标签页的域名
          const option = document.createElement('option');
          option.value = `domain:${domain}`;
          option.textContent = `${this.getDomainIcon(domain)} ${domain} (${tabs.length})`;
          filterSelect.appendChild(option);
        }
      });

    // 恢复选中值
    filterSelect.value = currentValue;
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
  showWelcomeMessage() {
    this.showStatusMessage('👋 Welcome to TabMaster Pro! Click "❓ Help" for usage guide', 'success', 5000);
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

  async activateTab(tabId) {
    try {
      console.log('🎯 激活标签页:', tabId);
      
      // 找到要激活的标签页信息
      const tab = this.tabs.find(t => t.id === tabId);
      if (tab) {
        // 保存最近访问记录
        this.saveRecentTab(tab);
      }
      
      await chrome.tabs.update(tabId, { active: true });
      
      // 激活后关闭弹窗
      window.close();
      
    } catch (error) {
      console.error('❌ 激活标签页失败:', error);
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
  
  new TabManagerPopup();
});