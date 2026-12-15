QT += quick quickcontrols2 network
CONFIG += c++17

TMOD_VERSION = $$system("node -p \"require('../package.json').version\"")
isEmpty(TMOD_VERSION): TMOD_VERSION = 0.0.0-dev
DEFINES += TMOD_VERSION=\\\"$$TMOD_VERSION\\\"

TARGET = trafficity-mod-manager
TEMPLATE = app

SOURCES += \
    main.cpp \
    Backend.cpp

HEADERS += \
    Backend.h

RESOURCES += qml.qrc

linux: QMAKE_CXXFLAGS += -mno-direct-extern-access
win32: RC_ICONS = $$PWD/../assets/logo.ico
