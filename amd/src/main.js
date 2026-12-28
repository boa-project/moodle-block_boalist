// This file is part of Moodle - http://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <http://www.gnu.org/licenses/>.

/**
 * Javascript to initialise the block.
 *
 * @module    block_boalist/main
 * @copyright 2020 David Herney @ BambuCo
 * @license   http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

define(['jquery', 'core/modal', 'core/modal_events', 'core/templates'],
        function($, Modal, ModalEvents, Templates) {

    /**
     * Return the "none" locale value from a BoA metadata field, or empty string.
     *
     * @param {Object|null|undefined} field Metadata field that may include .none.
     * @returns {string}
     */
    var metanone = function(field) {
        return (field && field.none !== undefined && field.none !== null) ? field.none : '';
    };

    /**
     * Format social score as avg / count, or 0 when missing.
     *
     * @param {Object|null|undefined} social Social payload from BoA.
     * @returns {string|number}
     */
    var safeSocialScore = function(social) {
        var score = (social && social.score && typeof social.score === 'object') ? social.score : {};
        if (score.avg !== undefined && score.avg !== null && score.count) {
            return score.avg + ' / ' + score.count;
        }
        return 0;
    };

    /**
     * Normalize a BoA resource so modal/viewer code can assume safe shapes.
     *
     * @param {Object|null|undefined} data Raw resource payload.
     * @returns {Object}
     */
    var normalizeResource = function(data) {
        if (!data || typeof data !== 'object') {
            data = {};
        }

        if (!data.manifest || typeof data.manifest !== 'object') {
            data.manifest = {};
        }

        if (Array.isArray(data.manifest.alternate)) {
            // Keep as-is.
        } else if (data.manifest.alternate) {
            data.manifest.alternate = [data.manifest.alternate];
        } else {
            data.manifest.alternate = [];
        }

        if (!data.metadata || typeof data.metadata !== 'object') {
            data.metadata = {};
        }
        if (!data.metadata.general || typeof data.metadata.general !== 'object') {
            data.metadata.general = {};
        }

        ['title', 'description', 'keywords'].forEach(function(key) {
            if (!data.metadata.general[key] || typeof data.metadata.general[key] !== 'object') {
                data.metadata.general[key] = {none: ''};
            } else if (data.metadata.general[key].none === null ||
                    data.metadata.general[key].none === undefined) {
                data.metadata.general[key].none = '';
            }
        });

        if (typeof data.metadata.general.keywords.none === 'object' &&
                Array.isArray(data.metadata.general.keywords.none)) {
            data.metadata.general.keywords.none = data.metadata.general.keywords.none.join(', ');
        }

        if (!data.social || typeof data.social !== 'object') {
            data.social = {};
        }
        if (!data.social.score || typeof data.social.score !== 'object') {
            data.social.score = {};
        }

        if (data.id === undefined || data.id === null) {
            data.id = '';
        }
        if (data.about === undefined || data.about === null) {
            data.about = '';
        }

        return data;
    };

    /**
     * Build HTML preview control for a resource.
     *
     * @param {Object} data Normalized resource.
     * @returns {string}
     */
    var chooseview = function(data) {
        var $res;
        var manifest = data.manifest || {};
        var metadata = data.metadata || {};
        var technical = metadata.technical || {};
        var resourceid = String(data.id || '');

        // If it is a external resource.
        if (manifest.conexion_type && manifest.conexion_type == 'external') {
            $res = $('<iframe></iframe>');
            $res.attr('src', manifest.url || '');

            var $reslink = $('<p><a target="_blank"></a></p>');
            $reslink.find('a').attr('href', manifest.url || '').html(manifest.url || '');

            return $res.get(0).outerHTML + $reslink.get(0).outerHTML;
        }

        if (technical.format) {

            if (technical.format.match(/pdf/gi) ||
                    technical.format.match(/html/gi) ||
                    technical.format.match(/tepuy/gi)) {
                $res = $('<iframe></iframe>');
                $res.attr('src', data.about + '/!/').attr('type', technical.format);

            } else {

                var src = '';
                var alternatebase;
                if (resourceid.indexOf('/content/') >= 0) {
                    alternatebase = resourceid.substr(resourceid.indexOf('/content/') + 9);
                } else {
                    alternatebase = manifest.entrypoint || '';
                }

                if (Array.isArray(manifest.alternate) && manifest.alternate.length && manifest.entrypoint) {
                    var alterpath = data.about + '/!/.alternate/' + alternatebase + '/';
                    var name = '';

                    if (technical.format.match(/video/gi) ||
                            technical.format.match(/audio/gi) ||
                            technical.format.match(/image/gi)) {

                        name = manifest.alternate.find(e => /small/g.test(e));

                        if (name) {
                            src = alterpath + name;
                        } else {
                            name = manifest.alternate.find(e => /medium/g.test(e));
                            if (name) {
                                src = alterpath + name;
                            } else {
                                src = data.about + '/!/' + manifest.entrypoint;
                            }
                        }
                    } else {
                        name = manifest.alternate.find(e => /thumb/g.test(e));
                        if (name) {
                            src = alterpath + name;
                        } else {
                            src = manifest.customicon || '';
                        }
                    }
                } else {
                    if (technical.format.match(/video/gi) ||
                            technical.format.match(/audio/gi) ||
                            technical.format.match(/image/gi)) {
                        src = data.about + '/!/';
                    } else {
                        src = manifest.customicon || '';
                    }
                }

                if (technical.format.match(/video/gi)) {
                    $res = $('<video controls><source></source></video>');
                    $res.find('source').attr('src', src).attr('type', technical.format);

                } else if (technical.format.match(/audio/gi)) {
                    $res = $('<audio controls><source></source></audio>');
                    $res.find('source').attr('src', src).attr('type', technical.format);

                } else {
                    $res = $('<img />');
                    $res.attr('src', src).attr('alt', metanone(metadata.general && metadata.general.title));
                }

            }

            return $res.get(0).outerHTML;
        }

        if (manifest.customicon) {
            $res = $('<img />');
            $res.attr('src', manifest.customicon)
                .attr('alt', metanone(metadata.general && metadata.general.title));
            return $res.get(0).outerHTML;
        }

        return '';
    };

    /**
     * Whether the resource can be downloaded from BoA.
     *
     * @param {Object} data Normalized resource.
     * @returns {boolean}
     */
    var isdownloadable = function(data) {
        var manifest = data.manifest || {};
        return !manifest.conexion_type || manifest.conexion_type != 'external';
    };

    /**
     * Return a block language string already loaded for JS, or a fallback.
     *
     * @param {string} key Language string identifier.
     * @param {string} fallback Value used when the string is not available.
     * @returns {string}
     */
    var getBoalistString = function(key, fallback) {
        var lang = (M.str && M.str.block_boalist) ? M.str.block_boalist : {};
        return (key in lang) ? lang[key] : fallback;
    };

    /**
     * Build modal body context from a BoA resource.
     *
     * @param {Object} data Resource payload.
     * @param {Array} socialnetworks Configured networks.
     * @param {string} langcomponent Component for alternate strings.
     * @returns {Object}
     */
    var buildModalContext = function(data, socialnetworks, langcomponent) {
        data = normalizeResource(data);
        data.custom = {};
        data.custom.preview = chooseview(data);
        data.custom.type = (data.metadata.technical && data.metadata.technical.format) ?
                data.metadata.technical.format : '';
        data.custom.score = safeSocialScore(data.social);
        data.custom.downloadable = isdownloadable(data);

        var socialnetworksitems = [];
        $.each(socialnetworks || [], function(i, v) {
            var url = v.url.replace('{url}', encodeURI(data.about + '/!/'));
            url = url.replace('{name}', metanone(data.metadata.general.title));

            socialnetworksitems.push({
                url: url,
                icon: v.icon
            });
        });
        data.custom.socialnetworks = socialnetworksitems;

        data.custom.alternates = [];
        if (Array.isArray(data.manifest.alternate) && data.manifest.entrypoint) {
            $.each(data.manifest.alternate, function(i, alt) {
                if (typeof alt !== 'string') {
                    return;
                }
                var str;
                var strkey = 'alternate_' + alt.substring(0, alt.indexOf('.'));
                var lang = (M.str && M.str[langcomponent]) ? M.str[langcomponent] : {};

                if (strkey in lang) {
                    str = lang[strkey];
                } else {
                    str = alt;
                }

                data.custom.alternates.push({
                    text: str,
                    url: data.about + '/!/.alternate/' + data.manifest.entrypoint + '/' + alt
                });
            });
        }

        return data;
    };

    /**
     * Initialise all for the block.
     *
     * @param {Array} socialnetworks Social network items for sharing.
     */
    var init = function(socialnetworks) {
        $('.block_boalist .one-resource').each(function() {
            var $resource = $(this);

            $resource.find('.panel-cover').on('click', function() {

                var modalresource = $resource.data('modal');

                if (modalresource) {
                    modalresource.show();
                    return;
                }

                var about = $resource.data('about');
                if (!about) {
                    return;
                }

                var titlepromise = $.Deferred();

                var request = $.get(about)
                    .then(function(data) {
                        data = buildModalContext(data, socialnetworks, 'block_boalist');
                        titlepromise.resolve(metanone(data.metadata.general.title));

                        var template = Templates.render('block_boalist/viewresource', data)
                            .then(function(html) {
                                var $html = $(html);

                                $html.find('[boa-act="rate"]').on('click', function() {
                                    var $rate = $(this);
                                    var params = {value: $rate.data('value')};

                                    $.post(data.about + '/scores', params, function() {})
                                        .done(function() {
                                            $html.find('[boa-act="rate"]').removeClass('active')
                                                .each(function(key, element) {
                                                    var $element = $(element);
                                                    if ($element.data('value') <= $rate.data('value')) {
                                                        $element.addClass('active');
                                                    }
                                                });
                                        });
                                });

                                return $html;
                            });

                        return template.promise();
                    })
                    .catch(function() {
                        titlepromise.resolve('');
                        return $('<div class="alert alert-danger"></div>')
                            .text(getBoalistString('errorloadingresource', ''));
                    });

                Modal.create({
                    title: titlepromise.promise(),
                    body: request.promise()
                })
                .then(function(modal) {
                    modalresource = modal;
                    modal.getModal().addClass('block_boalist-modal');
                    modal.show();

                    var root = modal.getRoot();
                    root.on(ModalEvents.hidden, function() {

                        // Stop audio and video when close the window.
                        $(modal.getBody()).find('video').each(function() {
                            this.pause();
                        });

                        $(modal.getBody()).find('audio').each(function() {
                            this.pause();
                        });

                        $(modal.getBody()).find('iframe').each(function() {
                            var $iframe = $(this);
                            $iframe.attr('src', 'about:blank');
                            $resource.data('modal', null);
                        });
                    });

                    $resource.data('modal', modalresource);
                });

            });
        });

    };

    return {
        init: init
    };
});
