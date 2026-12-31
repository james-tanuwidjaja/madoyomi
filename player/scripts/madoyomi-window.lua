-- Madoyomi's window fix for mpv on Windows, loaded from the config dir's scripts/ folder.
--
-- mpv 0.41 puts a maximized window back at the wrong size when it leaves fullscreen: the frame is wrapped around
-- the whole screen, so the title bar sits above it and the taskbar stays covered, and leaving fullscreen looks
-- like it did nothing. From a normal window it works. So a maximized window is un-maximized while it goes
-- fullscreen (nothing shows, the window covers the screen) and maximized again when it comes back. mpv 0.42, which
-- comes with Madoyomi, no longer needs this, but Settings, Player can name another mpv.

local remaximize = false

mp.observe_property("fullscreen", "bool", function(_, fullscreen)
  if fullscreen then
    if mp.get_property_bool("window-maximized") then
      remaximize = true
      mp.set_property_bool("window-maximized", false)
    end
  elseif remaximize then
    remaximize = false
    mp.set_property_bool("window-maximized", true)
  end
end)
