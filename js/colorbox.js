/**
 * @file
 * Colorbox module init js.
 */

(function ($) {

Backdrop.behaviors.initColorbox = {
  attach: function (context, settings) {
    Backdrop.colorbox.protectCreateImg();

    if (typeof $.colorbox !== 'function' || typeof settings.colorbox === 'undefined') {
      return;
    }

    if (settings.colorbox.mobiledetect && window.matchMedia) {
      // Disable Colorbox for small screens.
      var mq = window.matchMedia("(max-device-width: " + settings.colorbox.mobiledevicewidth + ")");
      if (mq.matches) {
        return;
      }
    }

    // Use "data-colorbox-gallery" if set otherwise use "rel".
    settings.colorbox.rel = function () {
      if ($(this).data('colorbox-gallery')) {
        return $(this).data('colorbox-gallery');
      }
      else {
        return $(this).attr('rel');
      }
    };

    $('.colorbox', context)
      .once('init-colorbox').each(function() {
        // Only images are supported for the "colorbox" class.
        // The "photo" setting forces the href attribute to be treated as an image.
        var extendParams = {
          photo: true
        };
        // If a title attribute is supplied, sanitize it.
        var title = $(this).attr('title');
        if (typeof title === 'undefined') {
          title = this.dataset.cboxTitle;
        }
        if (title) {
          extendParams.title = Backdrop.colorbox.sanitizeMarkup(title);
        }
        $(this).colorbox($.extend({}, settings.colorbox, extendParams));

        // Only allow http or https protocol in hrefs.
        var href = $(this).attr('href');
        var protocolRegex = /^(https?)/;
        if (href && href.substring(0, 1) !== '/') {
          var protocol = href.split(':')[0];
          // Use a regex to match http or https protocol.
          if (!protocolRegex.test(protocol)) {
            $(this).removeAttr('href');
          }
        }
        var dataHref = this.dataset.cboxHref;
        if (dataHref && dataHref.substring(0, 1) !== '/') {
          var dataProtocol = dataHref.split(':')[0];
          if (!protocolRegex.test(dataProtocol)) {
            delete this.dataset.cboxHref;
          }
        }
        // Since the sanitized title has been passed to colorbox settings,
        // delete the unsanitized data-cbox-title attribute.
        delete this.dataset.cboxTitle;
        // Disallow dangerous data attributes.
        delete this.dataset.cboxIframeAttrs;
        // Sanitize other data attributes.
        var sanitizeDataList = ['cboxNext', 'cboxPrevious', 'cboxCurrent',
          'cboxClose', 'cboxSlideshowstop', 'cboxSlideshowstart',
          'cboxXhrError', 'cboxImgerror', 'cboxHtml'
        ];
        for (var a of sanitizeDataList) {
          if (this.dataset.hasOwnProperty(a)) {
            this.dataset[a] = Backdrop.colorbox.sanitizeMarkup(this.dataset[a]);
          }
        }
      });

    $(context).on('cbox_complete', function () {
      Backdrop.attachBehaviors('#cboxLoadedContent');
    });
  }
};

// Create colorbox namespace if it doesn't exist.
if (!Backdrop.hasOwnProperty('colorbox')) {
  Backdrop.colorbox = {};
}

/**
 * Global function to allow sanitizing captions and control strings.
 *
 * @param markup
 *   String containing potential markup.
 * @return @string
 *  Sanitized string with potentially dangerous markup removed.
 */
Backdrop.colorbox.sanitizeMarkup = function(markup) {
  // If DOMPurify installed, allow some HTML. Otherwise, treat as plain text.
  if (typeof DOMPurify !== 'undefined') {
    var purifyConfig = {
      ALLOWED_TAGS: [
        'a',
        'b',
        'strong',
        'i',
        'em',
        'u',
        'cite',
        'code',
        'br'
      ],
      ALLOWED_ATTR: [
        'href',
        'hreflang',
        'title',
        'target'
      ]
    }
    if (Backdrop.settings.hasOwnProperty('dompurify_custom_config')) {
      purifyConfig = Backdrop.settings.dompurify_custom_config;
    }
    return DOMPurify.sanitize(markup, purifyConfig);
  }
  else {
    return Backdrop.checkPlain(markup);
  }
}

/**
 * Wraps the Colorbox createImg setting to filter data-cbox-img-attrs.
 *
 * The library copies every key of the data-cbox-img-attrs JSON onto the image
 * element as a DOM property, so innerHTML or outerHTML would inject markup.
 * Wrapping the library default covers every Colorbox link, including
 * colorbox-load and colorbox-inline links.
 */
Backdrop.colorbox.protectCreateImg = function() {
  if (!$.colorbox || !$.colorbox.settings || !$.isFunction($.colorbox.settings.createImg) || $.colorbox.settings.createImg.backdropColorboxProtected) {
    return;
  }
  var createImg = $.colorbox.settings.createImg;
  var protectedCreateImg = function() {
    var restrict = Drupal.settings.colorbox && Drupal.settings.colorbox.imgAttrsAllowlist;
    var attrs = Backdrop.colorbox.sanitizeImgAttrs(this, restrict);
    if (!restrict) {
      return createImg.apply(this, arguments);
    }
    // Set attributes rather than properties, so the allowlisted names such as
    // referrerpolicy and aria-label take effect.
    var img = new Image();
    $.each(attrs, function(name, value) {
      img.setAttribute(name, value);
    });
    return img;
  };
  protectedCreateImg.backdropColorboxProtected = true;
  $.colorbox.settings.createImg = protectedCreateImg;
};

/**
 * Filters the data-cbox-img-attrs keys of a Colorbox link.
 *
 * Keep the allowlist in sync with the colorbox_img_attrs_allowlist description
 * in colorbox.admin.inc.
 *
 * @param element
 *   The DOM element Colorbox is attached to.
 * @param restrict
 *   TRUE to keep only plain image attributes with string or number values,
 *   keyed by lowercase attribute name. FALSE to drop only the keys that inject
 *   markup, and store the result as the element's jQuery data for the library.
 * @return object
 *   The kept keys and values.
 */
Backdrop.colorbox.sanitizeImgAttrs = function(element, restrict) {
  var allowedAttrs = [
    'alt',
    'width',
    'height',
    'title',
    'loading',
    'decoding',
    'referrerpolicy',
    'usemap',
    'longdesc',
    'role'
  ];
  var deniedKeys = ['innerhtml', 'outerhtml', '__proto__'];
  // The library reads the jQuery data, which jQuery parses from the attribute.
  var attrs = $(element).data('cbox-img-attrs');
  var safeAttrs = {};
  var dropped = [];
  if (attrs === null || typeof attrs !== 'object' || (restrict && $.isArray(attrs))) {
    if (typeof attrs !== 'undefined') {
      dropped.push('(not a JSON object)');
    }
    attrs = {};
  }
  for (var key in attrs) {
    if (!Object.prototype.hasOwnProperty.call(attrs, key)) {
      continue;
    }
    var lowerKey = key.toLowerCase();
    var value = attrs[key];
    if (restrict) {
      if (($.inArray(lowerKey, allowedAttrs) !== -1 || /^aria-[a-z]+$/.test(lowerKey)) && (typeof value === 'string' || typeof value === 'number')) {
        safeAttrs[lowerKey] = String(value);
        continue;
      }
    }
    else if ($.inArray(lowerKey, deniedKeys) === -1) {
      safeAttrs[key] = value;
      continue;
    }
    dropped.push(key);
  }
  if (dropped.length && window.console && console.warn) {
    console.warn('Colorbox dropped data-cbox-img-attrs keys: ' + dropped.join(', '));
  }
  if (!restrict) {
    $(element).data('cbox-img-attrs', safeAttrs);
  }
  return safeAttrs;
};

})(jQuery);
