-- license:BSD-3-Clause
-- copyright-holders:MAMEdev Team

---------------------------------------------------------------------------
--
--   snowbros_web.lua
--
--   Generated from web/games/snowbros.json by
--   web/scripts/generate-subtarget.sh - do not edit
--
---------------------------------------------------------------------------

CPUS["M680X0"] = true
CPUS["MCS51"] = true
CPUS["Z80"] = true
MACHINES["GEN_LATCH"] = true
MACHINES["WATCHDOG"] = true
MACHINES["Z80DAISY"] = true
SOUNDS["OKIADPCM"] = true
SOUNDS["OKIM6295"] = true
SOUNDS["Y8950"] = true
SOUNDS["YM2151"] = true
SOUNDS["YM2413"] = true
SOUNDS["YM3526"] = true
SOUNDS["YM3812"] = true
SOUNDS["YMF262"] = true
SOUNDS["YMF278B"] = true

function createProjects_mame_snowbros_web(_target, _subtarget)
    project ("mame_snowbros_web")
    targetsubdir(_target .."_" .. _subtarget)
    kind (LIBTYPE)
    uuid (os.uuid("drv-mame-snowbros_web"))
    addprojectflags()

    includedirs {
        MAME_DIR .. "src/osd",
        MAME_DIR .. "src/emu",
        MAME_DIR .. "src/devices",
        MAME_DIR .. "src/mame/shared",
        MAME_DIR .. "src/lib",
        MAME_DIR .. "src/lib/util",
        MAME_DIR .. "src/lib/netlist",
        MAME_DIR .. "3rdparty",
        GEN_DIR  .. "mame/layout",
        ext_includedir("asio"),
        ext_includedir("flac"),
        ext_includedir("glm"),
        ext_includedir("jpeg"),
        ext_includedir("rapidjson"),
        ext_includedir("zlib"),
    }

    files{
        MAME_DIR .. "src/mame/kaneko/kan_pand.cpp",
        MAME_DIR .. "src/mame/kaneko/kan_pand.h",
        MAME_DIR .. "src/mame/kaneko/snowbros.cpp",
        MAME_DIR .. "src/mame/kaneko/snowbros.h",
        MAME_DIR .. "src/mame/kaneko/snowbros_v.cpp",
    }
end

function linkProjects_mame_snowbros_web(_target, _subtarget)
    links {
        "mame_snowbros_web",
    }
end
