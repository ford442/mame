-- license:BSD-3-Clause
-- copyright-holders:MAMEdev Team

---------------------------------------------------------------------------
--
--   gng_web.lua
--
--   Generated from web/games/gng.json by
--   web/scripts/generate-subtarget.sh - do not edit
--
---------------------------------------------------------------------------

CPUS["M6809"] = true
CPUS["Z80"] = true
MACHINES["GEN_LATCH"] = true
MACHINES["TTL74259"] = true
MACHINES["Z80DAISY"] = true
SOUNDS["YM2203"] = true
SOUNDS["YM2608"] = true
SOUNDS["YM2610"] = true
SOUNDS["YM2612"] = true
VIDEOS["BUFSPRITE"] = true

function createProjects_mame_gng_web(_target, _subtarget)
    project ("mame_gng_web")
    targetsubdir(_target .."_" .. _subtarget)
    kind (LIBTYPE)
    uuid (os.uuid("drv-mame-gng_web"))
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
        MAME_DIR .. "src/mame/capcom/gng.cpp",
    }
end

function linkProjects_mame_gng_web(_target, _subtarget)
    links {
        "mame_gng_web",
    }
end
