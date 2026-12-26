chrome.runtime.onMessage.addListener((message, sender) => {
  if (
    message !== 'open' ||
    sender.frameId !== 0 ||
    sender.origin !== 'https://bikenyc.netlify.app' ||
    !sender.tab
  )
    return
  chrome.tabs.create({ url: chrome.runtime.getURL('connect.html#' + sender.tab.id) })
})

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: 'https://bikenyc.netlify.app/' })
})
