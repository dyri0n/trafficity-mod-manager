cmake_minimum_required(VERSION 3.16)

file(READ "${CMAKE_CURRENT_SOURCE_DIR}/../package.json" _TMOD_PKG_JSON)
string(REGEX MATCH "\"version\"[ \t\r\n]*:[ \t\r\n]*\"([^\"]+)\"" _TMOD_VER_MATCH "${_TMOD_PKG_JSON}")
if(_TMOD_VER_MATCH)
    set(TMOD_VERSION "${CMAKE_MATCH_1}")
else()
    set(TMOD_VERSION "0.0.0-dev")
endif()
string(REGEX MATCH "^[0-9]+\\.[0-9]+\\.[0-9]+" TMOD_VERSION_NUMERIC "${TMOD_VERSION}")
if(NOT TMOD_VERSION_NUMERIC)
    set(TMOD_VERSION_NUMERIC "0.0.0")
endif()

project(trafficity-mod-manager VERSION ${TMOD_VERSION_NUMERIC} LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTORCC ON)

find_package(Qt6 REQUIRED COMPONENTS Quick QuickControls2 Network)

qt_add_executable(trafficity-mod-manager
    main.cpp
    Backend.h
    Backend.cpp
    qml.qrc
)

if(WIN32)
    target_sources(trafficity-mod-manager PRIVATE app.rc)
elseif(UNIX AND NOT APPLE)
    target_compile_options(trafficity-mod-manager PRIVATE -mno-direct-extern-access)
endif()

target_compile_definitions(trafficity-mod-manager PRIVATE TMOD_VERSION="${TMOD_VERSION}")
target_link_libraries(trafficity-mod-manager PRIVATE Qt6::Quick Qt6::QuickControls2 Qt6::Network)
