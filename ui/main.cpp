#include <QCoreApplication>
#include <QDir>
#include <QEventLoop>
#include <QFile>
#include <QGuiApplication>
#include <QIcon>
#include <QLocalServer>
#include <QLocalSocket>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QQuickStyle>
#include <QSettings>
#include <QSize>
#include <QTemporaryDir>
#include <QTimer>
#include <QWindow>

#include "Backend.h"

static int runSelfTest(int argc, char *argv[]) {
    QTemporaryDir tmp;
    if (!tmp.isValid()) return 1;
    const QString modsDir = tmp.filePath(QStringLiteral("mods"));
    qputenv("TRAFFICITY_MODS_DIR", modsDir.toUtf8());
    QSettings::setPath(QSettings::NativeFormat, QSettings::UserScope, tmp.path());
    QSettings::setPath(QSettings::IniFormat, QSettings::UserScope, tmp.path());

    QCoreApplication app(argc, argv);
    Backend backend;

    auto waitForSignal = [&](auto signalFn) {
        QEventLoop loop;
        QObject::connect(&backend, signalFn, &loop, &QEventLoop::quit);
        QTimer::singleShot(8000, &loop, &QEventLoop::quit);
        loop.exec();
    };
    auto findMod = [&](const QString &id) -> QVariantMap {
        for (const QVariant &v : backend.mods()) {
            const QVariantMap m = v.toMap();
            if (m.value(QStringLiteral("id")).toString() == id) return m;
        }
        return {};
    };

    if (backend.healthSummary().isEmpty()) {
        waitForSignal(&Backend::healthChanged);
    }
    backend.scaffoldMod(QStringLiteral("self-mod"), QStringLiteral("Self Mod"), QStringLiteral("Bot"), QStringLiteral("Test"), true, true, true, true);
    waitForSignal(&Backend::modsChanged);

    QVariantMap m = findMod(QStringLiteral("self-mod"));
    if (m.isEmpty() || m.value(QStringLiteral("publishable")).toBool() || !m.value(QStringLiteral("hasSettings")).toBool()) {
        qWarning("Self-test failed: scaffolded mod state invalid");
        return 2;
    }

    QFile modJs(QDir(modsDir).filePath(QStringLiteral("self-mod/mod.js")));
    if (!modJs.open(QIODevice::Append)) return 3;
    modJs.write("\n// edited\n");
    modJs.close();

    backend.saveModSettings(QStringLiteral("self-mod"), { { QStringLiteral("showBanner"), false } });
    waitForSignal(&Backend::modsChanged);
    m = findMod(QStringLiteral("self-mod"));
    if (!m.value(QStringLiteral("publishable")).toBool()) {
        qWarning("Self-test failed: edited mod should be publishable");
        return 4;
    }

    backend.forkMod(QStringLiteral("self-mod"), QStringLiteral("Self Mod Fork"), QStringLiteral("Forker"));
    waitForSignal(&Backend::modsChanged);
    QVariantMap f = findMod(QStringLiteral("self-mod-fork"));
    if (f.isEmpty() || f.value(QStringLiteral("publishable")).toBool() || f.value(QStringLiteral("forkedFromText")).toString().isEmpty()) {
        qWarning("Self-test failed: forked mod state invalid");
        return 5;
    }

    backend.removeMod(QStringLiteral("self-mod-fork"), QStringLiteral("self-mod-fork"));
    if (!findMod(QStringLiteral("self-mod-fork")).isEmpty()) {
        qWarning("Self-test failed: removeMod did not remove fork");
        return 6;
    }

    backend.toggleMod(QStringLiteral("self-mod"), true);
    if (!findMod(QStringLiteral("self-mod")).value(QStringLiteral("enabled")).toBool()) {
        qWarning("Self-test failed: toggleMod(true) did not enable mod");
        return 15;
    }
    backend.toggleMod(QStringLiteral("self-mod"), false);
    if (findMod(QStringLiteral("self-mod")).value(QStringLiteral("enabled")).toBool()) {
        qWarning("Self-test failed: toggleMod(false) did not disable mod");
        return 16;
    }

    // Semver & mod update detection checks
    if (Backend::compareVersions(QStringLiteral("1.1.0"), QStringLiteral("1.0.0")) <= 0 ||
        Backend::compareVersions(QStringLiteral("v1.10.0"), QStringLiteral("1.2.0")) <= 0 ||
        Backend::compareVersions(QStringLiteral("1.0.0"), QStringLiteral("1.0.0-beta.1")) <= 0 ||
        Backend::compareVersions(QStringLiteral("1.0.0-beta.10"), QStringLiteral("1.0.0-beta.2")) <= 0 ||
        Backend::compareVersions(QStringLiteral("1.0.0"), QStringLiteral("1.1.0")) >= 0 ||
        Backend::compareVersions(QStringLiteral("1.0.0"), QStringLiteral("v1.0.0+build1")) != 0 ||
        Backend::compareVersions(QStringLiteral("dev"), QStringLiteral("1.0.0")) != 0) {
        qWarning("Self-test failed: compareVersions edge cases");
        return 7;
    }
    if (!backend.isModUpdateAvailable(QStringLiteral("self-mod"), QStringLiteral("1.1.0")) ||
        backend.isModUpdateAvailable(QStringLiteral("self-mod"), QStringLiteral("1.0.0")) ||
        backend.isModUpdateAvailable(QStringLiteral("self-mod"), QStringLiteral("0.9.0")) ||
        backend.isModUpdateAvailable(QStringLiteral("nonexistent-mod"), QStringLiteral("2.0.0"))) {
        qWarning("Self-test failed: isModUpdateAvailable check");
        return 8;
    }

    // Issue #2: Game Dir persistence across Backend restarts
    const QString customGameDir = tmp.filePath(QStringLiteral("CustomTrafficity"));
    backend.setGameDir(customGameDir);
    {
        Backend reloaded;
        if (reloaded.gameDir() != customGameDir) {
            qWarning("Self-test failed: gameDir did not persist across restart");
            return 9;
        }
        reloaded.setGameDir(QString());
        Backend cleared;
        if (!cleared.gameDir().isEmpty()) {
            qWarning("Self-test failed: clearing gameDir did not remove persisted value");
            return 10;
        }
    }

    // Issue #3: Window geometry persistence & clamping
    const QVariantMap defaults = backend.loadWindowGeometry();
    if (defaults.value(QStringLiteral("width")).toInt() != 1060 ||
        defaults.value(QStringLiteral("height")).toInt() != 660 ||
        defaults.value(QStringLiteral("maximized")).toBool()) {
        qWarning("Self-test failed: default window geometry mismatch");
        return 11;
    }
    backend.saveWindowGeometry(1440, 900, true);
    const QVariantMap saved = backend.loadWindowGeometry();
    if (saved.value(QStringLiteral("width")).toInt() != 1440 ||
        saved.value(QStringLiteral("height")).toInt() != 900 ||
        !saved.value(QStringLiteral("maximized")).toBool()) {
        qWarning("Self-test failed: saved window geometry did not persist");
        return 12;
    }
    backend.saveWindowGeometry(300, 200, false);
    const QVariantMap clamped = backend.loadWindowGeometry();
    if (clamped.value(QStringLiteral("width")).toInt() != 960 ||
        clamped.value(QStringLiteral("height")).toInt() != 500 ||
        clamped.value(QStringLiteral("maximized")).toBool()) {
        qWarning("Self-test failed: window geometry did not clamp to minimum bounds");
        return 13;
    }

    // Opt-in beta update channel persistence
    backend.setBetaUpdatesEnabled(true);
    {
        Backend reloadedBeta;
        if (!reloadedBeta.betaUpdatesEnabled()) {
            qWarning("Self-test failed: betaUpdatesEnabled did not persist");
            return 14;
        }
        reloadedBeta.setBetaUpdatesEnabled(false);
    }

    qInfo("Backend self-test passed.");
    return 0;
}

int main(int argc, char *argv[]) {
    for (int i = 1; i < argc; i++) {
        if (qstrcmp(argv[i], "--self-test") == 0) {
            return runSelfTest(argc, argv);
        }
    }

    QGuiApplication app(argc, argv);
    app.setApplicationName(QStringLiteral("Trafficity Mod Manager"));
    app.setDesktopFileName(QStringLiteral("trafficity-mod-manager"));

    // Enforce single instance: if already running, ask the existing window to raise and exit.
    QString userKey = QString::fromLocal8Bit(qgetenv("USER"));
    if (userKey.isEmpty()) userKey = QString::fromLocal8Bit(qgetenv("USERNAME"));
    const QString serverName = userKey.isEmpty()
        ? QStringLiteral("trafficity-mod-manager-instance")
        : QStringLiteral("trafficity-mod-manager-instance-%1").arg(userKey);

    {
        QLocalSocket probe;
        probe.connectToServer(serverName, QIODevice::WriteOnly);
        if (probe.waitForConnected(250)) {
            probe.write("RAISE\n");
            probe.waitForBytesWritten(500);
            probe.disconnectFromServer();
            return 0;
        }
    }

    QLocalServer instanceServer;
    QLocalServer::removeServer(serverName);
    instanceServer.listen(serverName);

    QIcon appIcon;
    appIcon.addFile(QStringLiteral(":/icons/logo128.png"), QSize(128, 128));
    appIcon.addFile(QStringLiteral(":/icons/logo256.png"), QSize(256, 256));
    appIcon.addFile(QStringLiteral(":/icons/logo512.png"), QSize(512, 512));
    app.setWindowIcon(appIcon);
    QQuickStyle::setStyle(QStringLiteral("Basic"));

    Backend backend;

    QQmlApplicationEngine engine;
    QObject::connect(&instanceServer, &QLocalServer::newConnection, &app, [&instanceServer, &engine]() {
        while (QLocalSocket *client = instanceServer.nextPendingConnection()) {
            client->readAll();
            client->disconnectFromServer();
            client->deleteLater();
        }
        for (QObject *obj : engine.rootObjects()) {
            if (auto *win = qobject_cast<QWindow *>(obj)) {
                if (win->windowState() & Qt::WindowMinimized) {
                    win->showNormal();
                }
                win->show();
                win->raise();
                win->requestActivate();
                break;
            }
        }
    });
    engine.rootContext()->setContextProperty(QStringLiteral("backend"), &backend);
    const QUrl url(QStringLiteral("qrc:/Main.qml"));
    QObject::connect(
        &engine,
        &QQmlApplicationEngine::objectCreated,
        &app,
        [url](QObject *obj, const QUrl &objUrl) {
            if (!obj && url == objUrl) {
                QCoreApplication::exit(-1);
            }
        },
        Qt::QueuedConnection);
    engine.load(url);

    return app.exec();
}
