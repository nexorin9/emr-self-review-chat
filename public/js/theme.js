/**
 * 主题切换功能
 * 支持浅色/深色主题切换
 */

const ThemeManager = {
  STORAGE_KEY: 'emr_theme',
  THEMES: {
    light: 'light',
    dark: 'dark'
  },

  /**
   * 初始化主题
   */
  init() {
    // 读取保存的主题或检测系统偏好
    const savedTheme = localStorage.getItem(this.STORAGE_KEY);
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = savedTheme || (systemPrefersDark ? this.THEMES.dark : this.THEMES.light);
    this.applyTheme(theme);

    // 监听系统主题变化
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      if (!localStorage.getItem(this.STORAGE_KEY)) {
        this.applyTheme(e.matches ? this.THEMES.dark : this.THEMES.light);
      }
    });
  },

  /**
   * 切换主题
   */
  toggle() {
    const currentTheme = this.getCurrentTheme();
    const newTheme = currentTheme === this.THEMES.light ? this.THEMES.dark : this.THEMES.light;
    this.applyTheme(newTheme);
    return newTheme;
  },

  /**
   * 获取当前主题
   */
  getCurrentTheme() {
    const theme = localStorage.getItem(this.STORAGE_KEY);
    if (theme && Object.values(this.THEMES).includes(theme)) {
      return theme;
    }
    // 检测当前 CSS 应用的主题
    const html = document.documentElement;
    if (html.classList.contains('dark')) {
      return this.THEMES.dark;
    }
    return this.THEMES.light;
  },

  /**
   * 应用主题
   */
  applyTheme(theme) {
    const html = document.documentElement;
    const body = document.body;

    // 移除旧主题类
    html.classList.remove(this.THEMES.light, this.THEMES.dark);
    body.classList.remove(this.THEMES.light, this.THEMES.dark);

    // 应用新主题
    html.classList.add(theme);
    body.classList.add(theme);

    // 保存到 localStorage
    localStorage.setItem(this.STORAGE_KEY, theme);

    // 更新切换按钮图标
    this.updateToggleIcon(theme);
  },

  /**
   * 更新切换按钮图标
   */
  updateToggleIcon(theme) {
    const toggleBtn = document.getElementById('themeToggle');
    if (toggleBtn) {
      const icon = toggleBtn.querySelector('.theme-icon');
      if (icon) {
        icon.textContent = theme === this.THEMES.dark ? '☀️' : '🌙';
      }
    }
  }
};

// 导出全局函数
window.ThemeManager = ThemeManager;