cmake_minimum_required(VERSION 3.16)
project(trafficity-mod-manager VERSION 1.4.5 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTORCC ON)

find_package(Qt6 REQUIRED COMPONENTS Quick QuickControls2)

qt_add_executable(trafficity-mod-manager
    main.cpp
    Backend.h
    Backend.cpp
    qml.qrc
)

target_link_libraries(trafficity-mod-manager PRIVATE Qt6::Quick Qt6::QuickControls2)
