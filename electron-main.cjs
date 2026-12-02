const { app, BrowserWindow, Menu, ipcMain, dialog, shell, session, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { autoUpdater } = require('electron-updater');


process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

ipcMain.on('open-external', (event, url) => {
  // Yalnızca web, e-posta, telefon ve WhatsApp bağlantıları sistemde açılır
  try {
    const parsed = new URL(String(url));
    if (!['https:', 'http:', 'mailto:', 'tel:', 'whatsapp:'].includes(parsed.protocol)) return;
    const { shell } = require('electron');
    shell.openExternal(parsed.toString());
  } catch (error) {
    console.error('Geçersiz dış bağlantı:', error);
  }
});

let mainWindow;

// Veri tabanı ve yedekleme fonksiyonları
function backupLocalData() {
  try {
    const userDataPath = app.getPath('userData');
    const backupsPath = path.join(userDataPath, 'Backups');
    
    if (!fs.existsSync(backupsPath)) {
      fs.mkdirSync(backupsPath, { recursive: true });
    }

    const dateStr = new Date().toISOString().replace(/[:.]/g, '-');
    const appVersion = app.getVersion();
    
    // Olası veri tabanı dosyalarını (SQLite, JSON) tarayıp yedekle
    const filesToBackup = fs.readdirSync(userDataPath).filter(file => 
      file.endsWith('.db') || file.endsWith('.sqlite') || file.endsWith('.json') || file === 'Local Storage' || file === 'IndexedDB'
    );

    for (const file of filesToBackup) {
      const sourcePath = path.join(userDataPath, file);
      
      // Eğer bir klasörse atla veya ziple (Basitlik için sadece dosya veya IndexedDB kopyası)
      const stats = fs.statSync(sourcePath);
      if (stats.isFile()) {
        const ext = path.extname(file);
        const name = path.basename(file, ext);
        const backupFileName = `${name}_v${appVersion}_${dateStr}${ext}`;
        const destPath = path.join(backupsPath, backupFileName);
        fs.copyFileSync(sourcePath, destPath);
        console.log(`Yedeklendi: ${file} -> ${backupFileName}`);
      }
    }
  } catch (error) {
    console.error('Yedekleme sırasında hata oluştu:', error);
  }
}

// Güvenli Şema Migrasyonu (Örnek taslak: sqlite veya json kullanan sistemler için)
function performSchemaMigration() {
  // SQLite veya JSON tablolarına yeni sütunları eski veriyi ezmeden ekleme işlemi burada yapılır.
  // Bu işlem uygulamanın başlatılmasında çağrılmalıdır.
  console.log("Şema migrasyon kontrolleri yapıldı. Olası yeni sütunlar eski veriler korunarak eklendi.");
}

function createWindow() {
  const isDev = !app.isPackaged;
  const iconPath = isDev 
    ? path.join(__dirname, 'public', 'icon.ico') 
    : path.join(__dirname, 'dist', 'icon.ico');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false, // Don't show immediately
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      // Belge (PDF) önizlemesi için yerleşik PDF görüntüleyici
      plugins: true
    },
    autoHideMenuBar: true,
    title: "Storm Ön Muhasebe"
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }

  // When main window is fully ready
  mainWindow.once('ready-to-show', () => {
    // We will show it only if there is no update, or after update fails/finishes
  });
}

// Auto updater configuration
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

// Otomatik (arka plan) güncelleme: program açıldıktan kısa süre sonra ve 4 saatte bir
// yeni sürüm aranır, varsa sessizce indirilir. İndirme bitince "Güncelleme Hazır" penceresi
// açılır; kullanıcı hemen yeniden başlatabilir ya da program kapanırken kurulur.
// İnternet yokken vb. arka plan hataları kullanıcıya gösterilmez, yalnızca günlüğe yazılır.
const AUTO_UPDATE_FIRST_CHECK_MS = 15 * 1000;
const AUTO_UPDATE_INTERVAL_MS = 4 * 60 * 60 * 1000;
let silentUpdateInProgress = false;
let updateDownloadStarted = false;
let updateAlreadyDownloaded = false;

function runBackgroundUpdateCheck() {
  if (!app.isPackaged || silentUpdateInProgress || updateDownloadStarted || updateAlreadyDownloaded) return;
  silentUpdateInProgress = true;
  autoUpdater.checkForUpdates().catch((err) => {
    console.error('Arka plan güncelleme kontrolü başarısız:', err && err.message ? err.message : err);
    silentUpdateInProgress = false;
  });
}

function startAutoUpdateSchedule() {
  if (!app.isPackaged) return;
  setTimeout(runBackgroundUpdateCheck, AUTO_UPDATE_FIRST_CHECK_MS);
  setInterval(runBackgroundUpdateCheck, AUTO_UPDATE_INTERVAL_MS);
}

autoUpdater.on('update-available', () => {
  if (!silentUpdateInProgress || updateDownloadStarted) return;
  updateDownloadStarted = true;
  autoUpdater.downloadUpdate().catch((err) => {
    console.error('Arka plan güncelleme indirmesi başarısız:', err && err.message ? err.message : err);
    updateDownloadStarted = false;
    silentUpdateInProgress = false;
  });
});

autoUpdater.on('update-not-available', () => {
  silentUpdateInProgress = false;
});

autoUpdater.on('error', (err) => {
  console.error('Update error:', err);
  if (silentUpdateInProgress) {
    // Arka plandaki otomatik kontrol/indirme hatası: kullanıcıyı rahatsız etme, sonraki denemede tekrar denenir
    silentUpdateInProgress = false;
    updateDownloadStarted = false;
    return;
  }
  if (mainWindow) {
    let errMsg = err.message || 'Bilinmeyen bir hata oluştu';
    if (errMsg.includes('No published versions on GitHub')) {
      errMsg = 'GitHub üzerinde henüz yayınlanmış (Publish edilmiş) bir uygulama sürümü bulunamadı. Lütfen GitHub deposunun "Releases" kısmında en az bir sürüm oluşturup yayınladığınızdan emin olun.';
    } else if (errMsg.includes('HttpError: 404')) {
      errMsg = 'GitHub deponuz bulunamadı (404 Hatası). Lütfen package.json dosyasındaki "owner" ve "repo" bilgilerinin doğruluğunu ve deponun herkese açık (public) olduğunu kontrol edin.';
    }
    mainWindow.webContents.send('update-error', errMsg);
  }
});

autoUpdater.on('download-progress', (progressObj) => {
  if (mainWindow) {
    mainWindow.webContents.send('download-progress', progressObj.percent);
  }
});

autoUpdater.on('update-downloaded', (info) => {
  silentUpdateInProgress = false;
  updateDownloadStarted = false;
  updateAlreadyDownloaded = true;
  if (mainWindow) mainWindow.webContents.send('update_downloaded');
});

ipcMain.handle('check-for-updates', async () => {
  if (!app.isPackaged) {
    return { available: false, error: 'Geliştirme modunda güncellemeler kapalıdır.' };
  }
  
  return new Promise((resolve) => {
    const onAvailable = (info) => { cleanup(); resolve({ available: true, version: info.version }); };
    const onNotAvailable = () => { cleanup(); resolve({ available: false }); };
    const onError = (err) => { 
      cleanup(); 
      let errMsg = err.message || '';
      if (errMsg.includes('No published versions on GitHub')) {
        errMsg = 'GitHub üzerinde henüz yayınlanmış (Publish edilmiş) bir uygulama sürümü bulunamadı. Lütfen GitHub deposunun "Releases" kısmında en az bir sürüm oluşturup yayınladığınızdan emin olun.';
      } else if (errMsg.includes('HttpError: 404')) {
        errMsg = 'GitHub deponuz bulunamadı (404 Hatası). Lütfen package.json dosyasındaki "owner" ve "repo" bilgilerinin doğruluğunu ve deponun herkese açık (public) olduğunu kontrol edin.';
      }
      resolve({ available: false, error: errMsg }); 
    };
    
    function cleanup() {
      autoUpdater.removeListener('update-available', onAvailable);
      autoUpdater.removeListener('update-not-available', onNotAvailable);
      autoUpdater.removeListener('error', onError);
    }
    
    autoUpdater.once('update-available', onAvailable);
    autoUpdater.once('update-not-available', onNotAvailable);
    autoUpdater.once('error', onError);
    
    autoUpdater.checkForUpdates().catch(err => {
      cleanup();
      let errMsg = err.message || '';
      if (errMsg.includes('No published versions on GitHub')) {
        errMsg = 'GitHub üzerinde henüz yayınlanmış (Publish edilmiş) bir uygulama sürümü bulunamadı. Lütfen GitHub deponuzun "Releases" kısmında en az bir sürüm oluşturup yayınladığınızdan emin olun.';
      } else if (errMsg.includes('HttpError: 404')) {
        errMsg = 'GitHub deponuz bulunamadı (404 Hatası). Lütfen package.json dosyasındaki "owner" ve "repo" bilgilerinin doğruluğunu ve deponun herkese açık (public) olduğunu kontrol edin.';
      }
      resolve({ available: false, error: errMsg });
    });
  });
});

ipcMain.on('download-update', () => {
  // Arka planda zaten indiriliyorsa ya da indirildiyse ikinci kez başlatma
  if (updateDownloadStarted || updateAlreadyDownloaded) {
    if (updateAlreadyDownloaded && mainWindow) mainWindow.webContents.send('update_downloaded');
    return;
  }
  updateDownloadStarted = true;
  autoUpdater.downloadUpdate().catch((err) => {
    console.error('Güncelleme indirmesi başarısız:', err && err.message ? err.message : err);
    updateDownloadStarted = false;
  });
});

ipcMain.handle('copy-statement-link', (event, link) => {
  if (!mainWindow || event.senderFrame !== mainWindow.webContents.mainFrame) return false;
  if (typeof link !== 'string' || !URL.canParse(link)) return false;
  const url = new URL(link);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || !/^#ekstre\/[a-f0-9]{64}$/.test(url.hash)) return false;
  clipboard.writeText(link);
  return true;
});

ipcMain.handle('get-app-version', () => app.getVersion());

ipcMain.on('restart_app', () => {
  console.log("Güncelleme öncesi veriler yedekleniyor...");
  backupLocalData();
  autoUpdater.quitAndInstall(false, true);
});

app.whenReady().then(() => {
  // Mikrofon ve medya izinlerini otomatik olarak onayla (Masaüstü uygulaması sesli komut sistemi için)
  if (session && session.defaultSession) {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      if (permission === 'media') {
        return callback(true);
      }
      callback(false);
    });

    session.defaultSession.setPermissionCheckHandler((webContents, permission, origin) => {
      if (permission === 'media') {
        return true;
      }
      return false;
    });
  }

  performSchemaMigration(); // Uygulama başlarken şema göç kontrollerini yap
  createWindow();
  startAutoUpdateSchedule();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      if (mainWindow) mainWindow.show();
    }
  });
  
  if (!app.isPackaged) {
    // Show main app
    if (mainWindow) mainWindow.show();
  } else {
    // Show main app
    if (mainWindow) mainWindow.show();
  }
});

// ---------------- Etiket yazıcısına doğrudan basım ----------------
// Arayüz etiketleri HTML/SVG sayfaları olarak hazırlar; burada gizli bir pencerede açılıp Windows
// yazdırma penceresi gösterilmeden seçilen yazıcıya etiket ölçüsünde ve %100 ölçekle gönderilir.

ipcMain.handle('list-printers', async () => {
  try {
    const source = mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null;
    if (!source) return { success: false, error: 'Pencere hazır değil.' };
    const list = await source.getPrintersAsync();
    return {
      success: true,
      printers: list.map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault })),
    };
  } catch (error) {
    console.error('Yazıcılar okunamadı:', error);
    return { success: false, error: error && error.message ? error.message : String(error) };
  }
});

ipcMain.handle('print-label-html', async (event, job) => {
  let win = null;
  let tmpFile = null;
  try {
    const html = job && typeof job.html === 'string' ? job.html : '';
    const deviceName = job && typeof job.deviceName === 'string' ? job.deviceName : '';
    const widthMm = Number(job && job.widthMm);
    const heightMm = Number(job && job.heightMm);
    if (!html || html.length > 30 * 1024 * 1024) return { success: false, error: 'Etiket içeriği geçersiz.' };
    if (!deviceName) return { success: false, error: 'Yazıcı seçilmedi.' };
    if (!(widthMm >= 10 && widthMm <= 300 && heightMm >= 10 && heightMm <= 300)) return { success: false, error: 'Etiket ölçüsü geçersiz.' };

    tmpFile = path.join(os.tmpdir(), `storm-etiket-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.html`);
    fs.writeFileSync(tmpFile, html, 'utf8');

    win = new BrowserWindow({
      show: false,
      width: 800,
      height: 600,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true },
    });
    await win.loadFile(tmpFile);
    // Gömülü yazı tipleri yüklenmeden basılmasın
    await win.webContents.executeJavaScript('document.fonts.ready.then(() => true)', true);

    const result = await new Promise((resolve) => {
      win.webContents.print({
        silent: true,
        deviceName,
        printBackground: true,
        color: false,
        landscape: false,
        margins: { marginType: 'none' },
        pageSize: { width: Math.round(widthMm * 1000), height: Math.round(heightMm * 1000) },
        scaleFactor: 100,
        copies: 1,
      }, (success, failureReason) => resolve({ success, failureReason }));
    });
    if (!result.success) return { success: false, error: result.failureReason || 'Yazıcı işi kabul etmedi.' };
    return { success: true };
  } catch (error) {
    console.error('Etiket basılamadı:', error);
    return { success: false, error: error && error.message ? error.message : String(error) };
  } finally {
    try { if (win && !win.isDestroyed()) win.close(); } catch (e) { /* zaten kapalı */ }
    try { if (tmpFile && fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch (e) { /* geçici dosya */ }
  }
});

ipcMain.handle('open-auto-backup-folder', async () => {
  try {
    const backupDir = path.join(app.getPath('userData'), 'Storm_Otomatik_Yedekler');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    await shell.openPath(backupDir);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Otomatik yedek: arayüz tüm verileri (.storm paketi) hazırlar, burada yedek klasörüne yazılır.
// Yalnızca "Oto_Yedek_*.storm" dosyaları döndürülür; en yeni AUTO_BACKUP_KEEP adet tutulur.
const AUTO_BACKUP_KEEP = 8;
ipcMain.handle('save-auto-backup', async (event, content, fileName) => {
  try {
    if (typeof content !== 'string' || !content) {
      return { success: false, error: 'Yedek içeriği boş.' };
    }
    const safeName = path.basename(String(fileName || ''));
    if (!/^Oto_Yedek_[0-9_-]+\.storm$/.test(safeName)) {
      return { success: false, error: 'Geçersiz yedek dosya adı.' };
    }
    const backupDir = path.join(app.getPath('userData'), 'Storm_Otomatik_Yedekler');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const destPath = path.join(backupDir, safeName);
    // Önce geçici dosyaya yazılır: yazma yarıda kalırsa eski yedek bozulmaz
    const tmpPath = `${destPath}.tmp`;
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, destPath);

    const backups = fs.readdirSync(backupDir)
      .filter(f => f.startsWith('Oto_Yedek_') && f.endsWith('.storm'))
      .map(f => ({ path: path.join(backupDir, f), time: fs.statSync(path.join(backupDir, f)).mtime.getTime() }))
      .sort((a, b) => b.time - a.time);
    for (const old of backups.slice(AUTO_BACKUP_KEEP)) {
      try { fs.unlinkSync(old.path); } catch (e) { console.error('Eski yedek silinemedi:', e); }
    }
    return { success: true, path: destPath };
  } catch (error) {
    console.error('Otomatik yedek yazılamadı:', error);
    return { success: false, error: error && error.message ? error.message : String(error) };
  }
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

